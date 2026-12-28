// Desktop check of the engine wrapper with a real GGUF file: load, generate twice, stop mid-way, reject a missing file.
#include "exai_llm.h"
#include <cstdio>
int main(int argc, char ** argv) {
    if (argc < 2) { std::fprintf(stderr, "usage: exai_host_test model.gguf\n"); return 2; }
    std::string err;
    if (exai::load("/nonexistent/model.gguf", 2, 1024, err) || err != "model") { std::fprintf(stderr, "FAIL: missing file accepted\n"); return 1; }
    if (exai::generate({{"user", "hi"}}, 4, [](const std::string &) { return true; }, err) != -1) { std::fprintf(stderr, "FAIL: generated without a model\n"); return 1; }
    if (!exai::load(argv[1], 2, 1024, err)) { std::fprintf(stderr, "FAIL: load %s\n", err.c_str()); return 1; }
    std::string a; int n = exai::generate({{"user", "Once upon a time"}}, 24, [&](const std::string & t) { a += t; return true; }, err);
    if (n <= 0 || a.empty()) { std::fprintf(stderr, "FAIL: no text (%d, %s)\n", n, err.c_str()); return 1; }
    std::printf("generated %d tokens: %s\n", n, a.c_str());
    int pieces = 0; n = exai::generate({{"user", "Once upon a time"}, {"assistant", a}, {"user", "And then?"}}, 64, [&](const std::string &) { return ++pieces < 3; }, err);
    if (n < 0 || pieces > 3) { std::fprintf(stderr, "FAIL: stop ignored (%d pieces)\n", pieces); return 1; }
    std::string big(20000, 'a'); for (size_t i = 0; i < big.size(); i += 2) big[i] = ' ';
    if (exai::generate({{"user", big}}, 4, [](const std::string &) { return true; }, err) != -1 || err != "long") { std::fprintf(stderr, "FAIL: oversized prompt accepted (%s)\n", err.c_str()); return 1; }
    exai::unload();
    if (exai::loaded()) { std::fprintf(stderr, "FAIL: still loaded\n"); return 1; }
    std::printf("PASS\n"); return 0;
}
