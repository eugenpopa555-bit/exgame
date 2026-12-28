#include "exai_llm.h"
#include "llama.h"
#include <atomic>
#include <mutex>

namespace exai {
namespace {
std::mutex g_lock;
llama_model * g_model = nullptr;
llama_context * g_ctx = nullptr;
llama_sampler * g_sampler = nullptr;
llama_batch_ext * g_batch = nullptr;
std::atomic<bool> g_stop{false};
bool g_backend = false;

void release() {
    if (g_batch) { llama_batch_ext_free(g_batch); g_batch = nullptr; }
    if (g_sampler) { llama_sampler_free(g_sampler); g_sampler = nullptr; }
    if (g_ctx) { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
}

// Length of the longest prefix of s that ends on a complete UTF-8 character.
size_t complete_utf8(const std::string & s) {
    size_t n = s.size(), i = n;
    while (i > 0 && n - i < 4) {
        unsigned char c = (unsigned char) s[i - 1];
        if ((c & 0xC0) == 0x80) { --i; continue; }
        size_t need = c < 0x80 ? 1 : (c & 0xE0) == 0xC0 ? 2 : (c & 0xF0) == 0xE0 ? 3 : (c & 0xF8) == 0xF0 ? 4 : 1;
        return (n - (i - 1)) >= need ? n : i - 1;
    }
    return n;
}

bool decode(const llama_token * tokens, int32_t count, llama_pos first) {
    llama_batch_ext_clear(g_batch);
    for (int32_t i = 0; i < count; ++i) {
        const int32_t idx = llama_batch_ext_add_token(g_batch, 0, tokens[i]);
        const llama_pos pos = first + i;
        llama_batch_ext_set_pos(g_batch, idx, &pos);
    }
    llama_batch_ext_set_output_logits(g_batch, count - 1, true);
    return llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, g_batch) == 0;
}
} // namespace

bool load(const std::string & path, int threads, int context, std::string & err) {
    std::lock_guard<std::mutex> guard(g_lock);
    release();
    if (!g_backend) {
        llama_log_set([](enum ggml_log_level, const char *, void *) {}, nullptr);
        llama_backend_init();
        g_backend = true;
    }
    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0; // CPU only: the app ships no GPU backend
    g_model = llama_model_load_from_file(path.c_str(), mp);
    if (!g_model) { err = "model"; return false; }
    llama_context_params cp = llama_context_default_params();
    const int32_t trained = llama_model_n_ctx_train(g_model);
    cp.n_ctx = (uint32_t) (trained > 0 && trained < context ? trained : context);
    cp.n_batch = 256;
    cp.n_threads = threads;
    cp.n_threads_batch = threads;
    cp.abort_callback = [](void *) { return g_stop.load(); };
    cp.abort_callback_data = nullptr;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) { release(); err = "memory"; return false; }
    g_sampler = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(g_sampler, llama_sampler_init_min_p(0.05f, 1));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_temp(0.7f));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
    g_batch = llama_batch_ext_init(g_ctx);
    if (!g_batch) { release(); err = "memory"; return false; }
    return true;
}

void unload() { g_stop = true; std::lock_guard<std::mutex> guard(g_lock); release(); }
bool loaded() { return g_ctx != nullptr; }
void stop() { g_stop = true; }

int generate(const std::vector<std::pair<std::string, std::string>> & messages, int max_tokens,
             const std::function<bool(const std::string &)> & piece, std::string & err) {
    std::lock_guard<std::mutex> guard(g_lock);
    if (!g_ctx) { err = "model"; return -1; }
    g_stop = false;
    const llama_vocab * vocab = llama_model_get_vocab(g_model);

    std::vector<llama_chat_message> chat;
    size_t chars = 0;
    for (const auto & m : messages) { chat.push_back({m.first.c_str(), m.second.c_str()}); chars += m.first.size() + m.second.size(); }
    std::string prompt;
    const char * tmpl = llama_model_chat_template(g_model, nullptr);
    std::vector<char> buf(chars * 2 + 1024);
    int32_t len = tmpl ? llama_chat_apply_template(tmpl, chat.data(), chat.size(), true, buf.data(), (int32_t) buf.size()) : -1;
    if (len > (int32_t) buf.size()) { buf.resize((size_t) len + 1); len = llama_chat_apply_template(tmpl, chat.data(), chat.size(), true, buf.data(), (int32_t) buf.size()); }
    if (len >= 0) prompt.assign(buf.data(), (size_t) len);
    else { // a model without a usable template: a plain, honest transcript
        for (const auto & m : messages) prompt += (m.first == "user" ? "User: " : m.first == "assistant" ? "Assistant: " : "") + m.second + "\n";
        prompt += "Assistant:";
    }

    const int32_t wanted = -llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), nullptr, 0, true, true);
    if (wanted <= 0) { err = "prompt"; return -1; }
    std::vector<llama_token> tokens((size_t) wanted);
    if (llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), tokens.data(), (int32_t) tokens.size(), true, true) < 0) { err = "prompt"; return -1; }
    const int32_t n_ctx = (int32_t) llama_n_ctx(g_ctx);
    if ((int32_t) tokens.size() > n_ctx - 16) { err = "long"; return -1; }

    llama_memory_clear(llama_get_memory(g_ctx), true);
    llama_sampler_reset(g_sampler);
    llama_pos pos = 0;
    for (size_t at = 0; at < tokens.size(); at += 256) {
        if (g_stop) return 0;
        const int32_t count = (int32_t) (tokens.size() - at < 256 ? tokens.size() - at : 256);
        if (!decode(tokens.data() + at, count, pos)) { err = g_stop ? "" : "decode"; return g_stop ? 0 : -1; }
        pos += count;
    }

    std::string pending;
    int produced = 0;
    while (produced < max_tokens && pos < n_ctx && !g_stop) {
        llama_token token = llama_sampler_sample(g_sampler, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, token)) break;
        char text[256];
        const int n = llama_token_to_piece(vocab, token, text, sizeof(text), 0, false);
        if (n < 0) { err = "piece"; return -1; }
        ++produced;
        pending.append(text, (size_t) n);
        const size_t whole = complete_utf8(pending);
        if (whole > 0) { const bool more = piece(pending.substr(0, whole)); pending.erase(0, whole); if (!more) break; }
        if (!decode(&token, 1, pos)) { if (g_stop) break; err = "decode"; return -1; }
        ++pos;
    }
    return produced;
}
} // namespace exai
