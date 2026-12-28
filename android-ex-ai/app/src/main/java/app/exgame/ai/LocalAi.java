package app.exgame.ai;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.nio.charset.StandardCharsets;

/**
 * The on-device AI engine (llama.cpp, CPU). A model becomes active only after its verified file really loads
 * and really produces text on this phone. Nothing here uses the network.
 */
final class LocalAi {
    interface Sink { boolean piece(byte[] utf8); void failed(byte[] code); }
    private static boolean present;
    static { try { System.loadLibrary("exai_llm"); present = true; } catch (Throwable e) { present = false; } }
    private static native byte[] nativeLoad(byte[] path, int threads, int context);
    private static native void nativeUnload();
    private static native void nativeStop();
    private static native int nativeGenerate(byte[][] roles, byte[][] contents, int maxTokens, Sink sink);

    private final LocalFiles files;
    private String loaded = "";
    private final StringBuilder text = new StringBuilder();
    private volatile boolean running;
    private volatile String failure = "";
    private Thread thread;

    LocalAi(LocalFiles files) { this.files = files; }
    static boolean available() { return present; }

    private static int threads() { return Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() - 2)); }
    private String load(String owner, String id) {
        File model = files.installed(owner, id); if (model == null) return "model";
        String key = owner + "/" + id; if (key.equals(loaded)) return "";
        loaded = "";
        byte[] err = nativeLoad(model.getAbsolutePath().getBytes(StandardCharsets.UTF_8), threads(), 2048);
        if (err != null) return new String(err, StandardCharsets.UTF_8);
        loaded = key; return "";
    }

    /** activeOf/setActive persist which verified model the account chose. */
    synchronized JSONObject command(String owner, JSONObject cmd, String active, java.util.function.Consumer<String> setActive) throws Exception {
        String op = cmd.getString("op"); JSONObject reply = new JSONObject().put("llm", present);
        if (active != null && !active.isEmpty() && files.installed(owner, active) == null) { active = ""; setActive.accept(""); }
        if (op.equals("llm-info")) { JSONObject m = active == null || active.isEmpty() ? null : files.meta(owner, active); return reply.put("active", active == null ? "" : active).put("title", m == null ? "" : m.optJSONObject("title") == null ? "" : m.optJSONObject("title").optString("en")); }
        if (!present) throw new Exception("Engine");
        if (op.equals("llm-release")) { stopNow(); nativeUnload(); loaded = ""; setActive.accept(""); return reply.put("ok", true); }
        if (op.equals("llm-stop")) { nativeStop(); return reply.put("ok", true); }
        if (op.equals("llm-poll")) { String out; synchronized (text) { out = text.toString(); text.setLength(0); } return reply.put("text", out).put("done", !running).put("error", failure); }
        if (op.equals("llm-activate")) {
            String id = cmd.getString("id"); JSONObject meta = files.meta(owner, id);
            if (meta == null || !"model".equals(meta.optString("kind"))) throw new Exception("Model");
            stopNow();
            String err = load(owner, id); if (!err.isEmpty()) { nativeUnload(); loaded = ""; throw new Exception(err); }
            // Proof on this phone: the model must really produce at least one token.
            final int[] pieces = {0};
            int made = nativeGenerate(new byte[][]{"user".getBytes(StandardCharsets.UTF_8)}, new byte[][]{"Hi".getBytes(StandardCharsets.UTF_8)}, 8, new Sink() { public boolean piece(byte[] b) { pieces[0]++; return true; } public void failed(byte[] c) {} });
            if (made <= 0) { nativeUnload(); loaded = ""; throw new Exception("Verify"); }
            setActive.accept(id); return reply.put("ok", true).put("active", id);
        }
        if (op.equals("llm-ask")) {
            if (active == null || active.isEmpty()) throw new Exception("Inactive");
            if (running) throw new Exception("Busy");
            JSONArray list = cmd.getJSONArray("messages"); int n = list.length(); if (n < 1 || n > 40) throw new Exception("Messages");
            final byte[][] roles = new byte[n][], contents = new byte[n][]; long size = 0;
            for (int i = 0; i < n; i++) { JSONObject m = list.getJSONObject(i); String role = m.getString("role"); if (!role.equals("user") && !role.equals("assistant") && !role.equals("system")) throw new Exception("Role"); roles[i] = role.getBytes(StandardCharsets.UTF_8); contents[i] = m.getString("content").getBytes(StandardCharsets.UTF_8); size += contents[i].length; }
            if (size > 24000) throw new Exception("Long");
            final String model = active; synchronized (text) { text.setLength(0); } failure = ""; running = true;
            thread = new Thread(() -> {
                try {
                    String err = load(owner, model);
                    if (!err.isEmpty()) { failure = err; return; }
                    nativeGenerate(roles, contents, 512, new Sink() {
                        public boolean piece(byte[] b) { synchronized (text) { text.append(new String(b, StandardCharsets.UTF_8)); } return true; }
                        public void failed(byte[] c) { failure = new String(c, StandardCharsets.UTF_8); }
                    });
                } catch (Throwable e) { failure = "engine"; } finally { running = false; }
            }, "exai-llm"); thread.start();
            return reply.put("ok", true);
        }
        throw new Exception("Op");
    }
    private void stopNow() { if (running) { nativeStop(); Thread t = thread; if (t != null) try { t.join(8000); } catch (InterruptedException ignored) {} } }
    void destroy() { if (present) { try { stopNow(); nativeUnload(); } catch (Throwable ignored) {} } }
}
