package app.exgame.ai;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Large downloads (maps, AI models, packages) kept in this app's private files, per account.
 * Bytes come only from the owner's Cloudflare R2 through a short-lived signed https link handed over by the app's own page.
 * Each file resumes from the bytes already stored and is installed only after its SHA-256 matches.
 */
final class LocalFiles {
    private static final String ID = "[a-z0-9][a-z0-9._-]{1,63}";
    private static final long MAX = 16L * 1024 * 1024 * 1024;
    private final Context context;
    private final File base;
    private final ConcurrentHashMap<String, Job> jobs = new ConcurrentHashMap<>();

    private static final class Job {
        volatile String state = "downloading", error = "";
        volatile long done;
        volatile boolean stop;
        volatile HttpURLConnection link;
        Thread thread;
    }

    LocalFiles(Context context) { this.context = context; base = new File(context.getFilesDir(), "exai-downloads"); base.mkdirs(); }

    private File dir(String owner) { File d = new File(base, owner); d.mkdirs(); return d; }
    /** The installed, verified file of a package, or null. Used by the local AI engine. */
    File installed(String owner, String id) { if (!id.matches(ID)) return null; File f = new File(dir(owner), id + ".bin"); return f.isFile() ? f : null; }
    JSONObject meta(String owner, String id) { try { return new JSONObject(new String(readAll(new File(dir(owner), id + ".json")), StandardCharsets.UTF_8)); } catch (Exception e) { return null; } }

    JSONObject command(String owner, JSONObject cmd) throws Exception {
        String op = cmd.getString("op"); JSONObject reply = new JSONObject();
        if (op.equals("dl-info")) return reply.put("dl", true).put("free", base.getUsableSpace()).put("used", size(context.getFilesDir().getParentFile()));
        if (op.equals("dl-list")) { JSONArray items = new JSONArray(); File[] all = dir(owner).listFiles(); if (all != null) for (File f : all) if (f.getName().endsWith(".bin")) { String id = f.getName().substring(0, f.getName().length() - 4); JSONObject m = meta(owner, id); if (m != null) items.put(m.put("bytes", f.length())); } return reply.put("items", items); }
        String id = cmd.getString("id"); if (!id.matches(ID)) throw new Exception("Id");
        String key = owner + "/" + id; File part = new File(dir(owner), id + ".part"), bin = new File(dir(owner), id + ".bin"), meta = new File(dir(owner), id + ".json");
        if (op.equals("dl-status")) {
            Job job = jobs.get(key);
            if (job != null) { reply.put("state", job.state).put("done", job.done).put("error", job.error); if (!job.state.equals("downloading") && !job.state.equals("verifying")) jobs.remove(key, job); return reply; }
            if (bin.isFile()) return reply.put("state", "done").put("done", bin.length());
            return reply.put("state", "paused").put("done", part.length());
        }
        if (op.equals("dl-stop")) { Job job = jobs.get(key); if (job != null) halt(job); return reply.put("ok", true); }
        if (op.equals("dl-delete")) { Job job = jobs.remove(key); if (job != null) { halt(job); try { job.thread.join(4000); } catch (InterruptedException ignored) {} } part.delete(); bin.delete(); meta.delete(); return reply.put("ok", true); }
        if (op.equals("dl-start")) {
            final URL url = new URL(cmd.getString("url")); final long total = cmd.getLong("total"); final String sha = cmd.getString("sha256"), info = cmd.optString("meta");
            String host = url.getHost() == null ? "" : url.getHost();
            if (!"https".equals(url.getProtocol()) || !host.endsWith(".r2.cloudflarestorage.com") || total <= 0 || total > MAX || !sha.matches("[a-f0-9]{64}") || info.length() > 8192) throw new Exception("Request");
            Job old = jobs.get(key); if (old != null && (old.state.equals("downloading") || old.state.equals("verifying"))) return reply.put("ok", true);
            bin.delete(); meta.delete();
            final Job job = new Job(); job.done = Math.min(part.length(), total); jobs.put(key, job);
            job.thread = new Thread(() -> run(job, url, part, bin, meta, total, sha, info), "exai-download"); job.thread.start();
            return reply.put("ok", true);
        }
        throw new Exception("Op");
    }
    private void halt(Job job) { job.stop = true; HttpURLConnection c = job.link; if (c != null) try { c.disconnect(); } catch (Exception ignored) {} }

    private void run(Job job, URL url, File part, File bin, File meta, long total, String sha, String info) {
        try {
            long offset = part.length(); if (offset > total) { part.delete(); offset = 0; }
            if (offset < total) {
                if (part.getParentFile().getUsableSpace() < total - offset + 32L * 1024 * 1024) { finish(job, "error", "space"); return; }
                HttpURLConnection c = (HttpURLConnection) url.openConnection(); job.link = c;
                c.setConnectTimeout(20000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(false);
                if (offset > 0) c.setRequestProperty("Range", "bytes=" + offset + "-");
                int code = c.getResponseCode();
                if (code == 401 || code == 403) { finish(job, "expired", ""); return; }
                if (code == 404) { finish(job, "error", "gone"); return; }
                boolean append = false;
                if (code == 206) { String range = c.getHeaderField("Content-Range"); if (range == null || !range.startsWith("bytes " + offset + "-")) { part.delete(); finish(job, "error", "network"); return; } append = true; }
                else if (code == 200) offset = 0;
                else { finish(job, "error", "network"); return; }
                job.done = offset;
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part, append)) {
                    byte[] buffer = new byte[256 * 1024]; int n;
                    while (!job.stop && (n = in.read(buffer)) > 0) {
                        if (offset + n > total) { out.close(); part.delete(); finish(job, "error", "integrity"); return; }
                        try { out.write(buffer, 0, n); } catch (IOException e) { out.getFD().sync(); finish(job, "error", part.getParentFile().getUsableSpace() < 8L * 1024 * 1024 ? "space" : "storage"); return; }
                        offset += n; job.done = offset;
                    }
                    out.getFD().sync();
                } finally { c.disconnect(); job.link = null; }
                if (job.stop) { finish(job, "paused", ""); return; }
                if (offset != total) { finish(job, "error", "network"); return; }
            }
            job.done = total; job.state = "verifying";
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (FileInputStream in = new FileInputStream(part)) { byte[] buffer = new byte[1024 * 1024]; int n; while ((n = in.read(buffer)) > 0) { if (job.stop) { finish(job, "paused", ""); return; } digest.update(buffer, 0, n); } }
            StringBuilder hex = new StringBuilder(); for (byte b : digest.digest()) hex.append(String.format("%02x", b));
            if (!hex.toString().equals(sha)) { part.delete(); finish(job, "error", "integrity"); return; }
            try (FileOutputStream out = new FileOutputStream(meta)) { out.write(info.getBytes(StandardCharsets.UTF_8)); }
            if (!part.renameTo(bin)) { finish(job, "error", "storage"); return; }
            finish(job, "done", "");
        } catch (IOException e) { finish(job, job.stop ? "paused" : "error", job.stop ? "" : "network"); }
        catch (Exception e) { finish(job, "error", "storage"); }
    }
    private void finish(Job job, String state, String error) { job.error = error; job.state = state; }
    private static byte[] readAll(File f) throws IOException { byte[] bytes = new byte[(int) f.length()]; try (FileInputStream in = new FileInputStream(f)) { int n = 0, r; while (n < bytes.length && (r = in.read(bytes, n, bytes.length - n)) > 0) n += r; } return bytes; }
    private static long size(File f) { if (f == null) return 0; if (f.isFile()) return f.length(); long sum = 0; File[] children = f.listFiles(); if (children != null) for (File c : children) sum += size(c); return sum; }
    void pauseOwner(String owner) { for (String key : jobs.keySet()) if (key.startsWith(owner + "/")) { Job j = jobs.get(key); if (j != null) halt(j); } }
    void clear(String owner) { for (String key : jobs.keySet()) if (key.startsWith(owner + "/")) { Job j = jobs.remove(key); if (j != null) halt(j); } File[] all = dir(owner).listFiles(); if (all != null) for (File f : all) f.delete(); }
}
