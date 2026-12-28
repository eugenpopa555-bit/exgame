// EX AI local engine: a small, blocking wrapper over the public llama.cpp API (llama.h only).
#pragma once
#include <functional>
#include <string>
#include <utility>
#include <vector>
namespace exai {
// Loads a GGUF model from a private file path. Any previous model is released first. Returns false and fills err on failure.
bool load(const std::string & path, int threads, int context, std::string & err);
void unload();
bool loaded();
// Formats the conversation with the model's own chat template and generates one reply.
// piece() receives complete UTF-8 text and returns false to stop. Returns the number of generated tokens, or -1 with err.
int generate(const std::vector<std::pair<std::string, std::string>> & messages, int max_tokens,
             const std::function<bool(const std::string &)> & piece, std::string & err);
// Asks a running generate() to stop after the current token. Safe from another thread.
void stop();
}
