// JNI bridge for app.exgame.ai.LocalAi. Text crosses as UTF-8 byte arrays, never as modified-UTF-8 strings.
#include "exai_llm.h"
#include <jni.h>

static std::string text_of(JNIEnv * env, jbyteArray bytes) {
    if (!bytes) return "";
    const jsize n = env->GetArrayLength(bytes);
    std::string out((size_t) n, '\0');
    if (n > 0) env->GetByteArrayRegion(bytes, 0, n, reinterpret_cast<jbyte *>(&out[0]));
    return out;
}
static jbyteArray bytes_of(JNIEnv * env, const std::string & s) {
    jbyteArray out = env->NewByteArray((jsize) s.size());
    if (out && !s.empty()) env->SetByteArrayRegion(out, 0, (jsize) s.size(), reinterpret_cast<const jbyte *>(s.data()));
    return out;
}

extern "C" {
// Returns null on success, or a short error code.
JNIEXPORT jbyteArray JNICALL Java_app_exgame_ai_LocalAi_nativeLoad(JNIEnv * env, jclass, jbyteArray path, jint threads, jint context) {
    std::string err;
    return exai::load(text_of(env, path), threads, context, err) ? nullptr : bytes_of(env, err);
}
JNIEXPORT void JNICALL Java_app_exgame_ai_LocalAi_nativeUnload(JNIEnv *, jclass) { exai::unload(); }
JNIEXPORT void JNICALL Java_app_exgame_ai_LocalAi_nativeStop(JNIEnv *, jclass) { exai::stop(); }
// roles/contents are parallel arrays of UTF-8 byte arrays. sink.piece(byte[]) returns false to stop.
// Returns the generated token count, or -1 (the error code is then delivered through sink.failed(byte[])).
JNIEXPORT jint JNICALL Java_app_exgame_ai_LocalAi_nativeGenerate(JNIEnv * env, jclass, jobjectArray roles, jobjectArray contents, jint max_tokens, jobject sink) {
    std::vector<std::pair<std::string, std::string>> messages;
    const jsize n = env->GetArrayLength(roles);
    for (jsize i = 0; i < n; ++i) {
        jbyteArray r = (jbyteArray) env->GetObjectArrayElement(roles, i), c = (jbyteArray) env->GetObjectArrayElement(contents, i);
        messages.emplace_back(text_of(env, r), text_of(env, c));
        env->DeleteLocalRef(r); env->DeleteLocalRef(c);
    }
    jclass cls = env->GetObjectClass(sink);
    jmethodID piece = env->GetMethodID(cls, "piece", "([B)Z"), failed = env->GetMethodID(cls, "failed", "([B)V");
    if (!piece || !failed) return -1;
    std::string err;
    const int made = exai::generate(messages, max_tokens, [&](const std::string & text) {
        jbyteArray b = bytes_of(env, text);
        const jboolean more = env->CallBooleanMethod(sink, piece, b);
        env->DeleteLocalRef(b);
        if (env->ExceptionCheck()) { env->ExceptionClear(); return false; }
        return more == JNI_TRUE;
    }, err);
    if (made < 0) { jbyteArray b = bytes_of(env, err); env->CallVoidMethod(sink, failed, b); env->DeleteLocalRef(b); if (env->ExceptionCheck()) env->ExceptionClear(); }
    return made;
}
}
