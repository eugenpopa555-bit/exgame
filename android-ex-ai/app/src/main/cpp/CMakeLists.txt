# EX AI local engine: llama.cpp (CPU) + a small JNI bridge. Needs the NDK and CMake from Android Studio's SDK Manager.
cmake_minimum_required(VERSION 3.22.1)
project(exai_llm LANGUAGES C CXX)
set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Only the library: no tools, examples, tests, server, network or GPU backends.
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_APP OFF CACHE BOOL "" FORCE)
set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_CPU_KLEIDIAI OFF CACHE BOOL "" FORCE)
set(GGML_CCACHE OFF CACHE BOOL "" FORCE)

set(LLAMA_DIR ${CMAKE_CURRENT_LIST_DIR}/../../../../llama.cpp)
add_subdirectory(${LLAMA_DIR} llama)

add_library(exai_core STATIC exai_llm.cpp)
target_link_libraries(exai_core PUBLIC llama)
target_include_directories(exai_core PUBLIC ${CMAKE_CURRENT_LIST_DIR})

if (ANDROID)
    add_library(exai_llm SHARED exai_jni.cpp)
    target_link_libraries(exai_llm PRIVATE exai_core log)
    # Play requires 16 KB page alignment on new devices.
    target_link_options(exai_llm PRIVATE "-Wl,-z,max-page-size=16384")
else()
    # Desktop self-test of the same wrapper: exai_host_test <model.gguf>
    add_executable(exai_host_test test/host_test.cpp)
    target_link_libraries(exai_host_test PRIVATE exai_core)
endif()
