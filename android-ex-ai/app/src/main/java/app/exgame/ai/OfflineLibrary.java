package app.exgame.ai;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.core.content.FileProvider;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Private, offline SQLite/files. Only an origin-bound port on the main app page receives commands. */
final class OfflineLibrary {
    private final Activity activity;
    private final FrameLayout root;
    private final SQLiteDatabase db;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ExecutorService quick = Executors.newSingleThreadExecutor();
    private final java.util.HashMap<WebView,WebMessagePort> ports = new java.util.HashMap<>();
    private final File files;
    private WebView reader;
    private String active;
    private final LocalFiles downloads;
    private final LocalAi localAi;
    private boolean openAi;
    OfflineLibrary(Activity activity, FrameLayout root) {
        this.activity = activity; this.root = root;
        db = activity.openOrCreateDatabase("exai-offline.db", 0, null);
        db.execSQL("CREATE TABLE IF NOT EXISTS entries (owner TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id))");
        db.execSQL("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)");
        files = new File(activity.getFilesDir(), "exai-offline"); files.mkdirs();
        active = readMeta("active");
        downloads = new LocalFiles(activity); localAi = new LocalAi(downloads);
        erase(new File(activity.getCacheDir(), "offline-share"));
    }
    private String readMeta(String key) { try (Cursor c = db.rawQuery("SELECT value FROM meta WHERE key=?", new String[]{key})) { return c.moveToFirst() ? c.getString(0) : ""; } }
    private void meta(String key, String value) { ContentValues row = new ContentValues(); row.put("key", key); row.put("value", value); db.insertWithOnConflict("meta", null, row, SQLiteDatabase.CONFLICT_REPLACE); }
    /** Called only after the main frame finishes on the app's own HTTPS page, or on the bundled reader. */
    void connect(WebView view, Uri origin) {
        String nonce = "exai-offline-" + UUID.randomUUID();
        WebMessagePort[] channel = view.createWebMessageChannel();
        WebMessagePort old=ports.put(view,channel[0]);if(old!=null)try{old.close();}catch(Exception ignored){}
        channel[0].setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                final String raw = message.getData();
                if (raw == null || raw.length() > 34 * 1024 * 1024) return;
                (raw.length() < 4096 && (raw.contains("\"dl-") || raw.contains("\"llm-poll") || raw.contains("\"llm-stop") || raw.contains("\"llm-info")) ? quick : worker).execute(() -> {
                    JSONObject reply = new JSONObject();
                    try {
                        JSONObject envelope = new JSONObject(raw); reply.put("id", envelope.getString("id"));
                        reply.put("result", command(envelope.getJSONObject("command")));
                    } catch (Exception e) { try { reply.put("error", "Local operation failed. Check device space and sign in again if needed."); } catch (Exception ignored) {} }
                    activity.runOnUiThread(() -> { try { port.postMessage(new WebMessage(reply.toString())); } catch (Exception ignored) {} });
                });
            }
        });
        String script = "(function(){var pending={};window.addEventListener('message',function accept(e){if(e.data!==" + JSONObject.quote(nonce) + "||!e.ports||!e.ports[0])return;window.removeEventListener('message',accept);var p=e.ports[0];p.onmessage=function(e){var r=JSON.parse(e.data),c=pending[r.id];if(c){delete pending[r.id];r.error?c.reject(new Error(r.error)):c.resolve(r.result)}};window.__exaiOfflineSend=function(command){return new Promise(function(resolve,reject){var id=crypto.randomUUID();pending[id]={resolve:resolve,reject:reject};p.postMessage(JSON.stringify({id:id,command:command}))})};window.dispatchEvent(new Event('exai-offline-ready'));window.postMessage('exai-offline-ready',location.origin)});})()";
        view.evaluateJavascript(script, (ignored) -> { try { view.postWebMessage(new WebMessage(nonce, new WebMessagePort[]{channel[1]}), origin); } catch (Exception ignoredError) {} });
    }
    private JSONObject command(JSONObject cmd) throws Exception {
        String op = cmd.getString("op");
        if (op.startsWith("dl-") || op.startsWith("llm-")) {
            final String owner; synchronized (this) { if (active == null || !active.matches("[a-f0-9]{64}")) throw new Exception("Locked"); owner = active; }
            if (op.startsWith("dl-")) { if (op.equals("dl-delete") && cmd.optString("id").equals(readMeta("llm:" + owner))) { localAi.command(owner, new JSONObject().put("op", "llm-release"), readMeta("llm:" + owner), (v) -> meta("llm:" + owner, v)); } return downloads.command(owner, cmd); }
            return localAi.command(owner, cmd, readMeta("llm:" + owner), (v) -> meta("llm:" + owner, v));
        }
        return stored(cmd);
    }
    private synchronized JSONObject stored(JSONObject cmd) throws Exception {
        String op = cmd.getString("op"); JSONObject reply = new JSONObject();
        if (op.equals("bind")) { String owner = cmd.getString("owner"); if (!owner.matches("[a-f0-9]{64}")) throw new Exception("Owner"); active = owner; meta("active", owner); return reply.put("owner", owner).put("ok", true); }
        if (op.equals("lock")) { if (active != null && !active.isEmpty()) downloads.pauseOwner(active); localAi.destroy(); active = ""; meta("active", ""); activity.runOnUiThread(this::close); return reply.put("ok", true); }
        if (active == null || !active.matches("[a-f0-9]{64}") || (cmd.has("owner") && !active.equals(cmd.getString("owner")))) throw new Exception("Locked");
        final String owner = active;
        if (op.equals("open")) { openAi = cmd.optBoolean("ai"); activity.runOnUiThread(this::open); return reply.put("ok", true); }
        if (op.equals("prefs")) { if (cmd.has("auto")) meta("auto:" + owner, cmd.getBoolean("auto") ? "true" : "false"); return reply.put("owner", owner).put("auto", "true".equals(readMeta("auto:" + owner))); }
        if (op.equals("copy")) { android.content.ClipboardManager clipboard=(android.content.ClipboardManager)activity.getSystemService(android.content.Context.CLIPBOARD_SERVICE);clipboard.setPrimaryClip(android.content.ClipData.newPlainText("EX AI",cmd.optString("text")));return reply.put("ok",true); }
        if (op.equals("share") || op.equals("view")) {
            Intent intent = new Intent(op.equals("view") ? Intent.ACTION_VIEW : Intent.ACTION_SEND);
            if (cmd.has("file")) { JSONObject m = cmd.getJSONObject("file"); byte[] bytes = decode(m); File dir = new File(activity.getCacheDir(), "offline-share"); dir.mkdirs(); File file = new File(dir, UUID.randomUUID() + safeExtension(m.getString("mime"))); try (FileOutputStream out = new FileOutputStream(file)) { out.write(bytes); } Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", file); intent.setType(m.getString("mime")); if(op.equals("view"))intent.setDataAndType(uri,m.getString("mime"));else intent.putExtra(Intent.EXTRA_STREAM, uri); intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); }
            else { intent.setType("text/plain"); intent.putExtra(Intent.EXTRA_TEXT, cmd.optString("text")); }
            activity.runOnUiThread(() -> {try{activity.startActivity(Intent.createChooser(intent, "EX AI"));}catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(activity,"Install a PDF viewer to open this file",android.widget.Toast.LENGTH_LONG).show();}}); return reply.put("ok", true);
        }
        if (op.equals("clear")) { try { if (LocalAi.available()) localAi.command(owner, new JSONObject().put("op", "llm-release"), "", (v) -> meta("llm:" + owner, v)); } catch (Exception ignored) {} meta("llm:" + owner, ""); downloads.clear(owner); db.delete("entries", "owner=?", new String[]{owner}); erase(new File(files, owner)); meta("auto:" + owner, "false"); return reply.put("ok", true); }
        String id = cmd.optString("id");
        if (op.equals("delete")) { db.delete("entries", "owner=? AND id=?", new String[]{owner,id}); erase(new File(new File(files, owner), id)); return reply.put("ok", true); }
        if (op.equals("put")) {
            if(cmd.getJSONObject("entry").toString().length()>48*1024*1024)throw new Exception("Saved copy exceeds device memory limit");
            if(cmd.getJSONObject("entry").optBoolean("automatic")&&!"true".equals(readMeta("auto:"+owner)))throw new Exception("Autosave is off");
            JSONObject entry = cmd.getJSONObject("entry"); id = entry.getString("id");
            if (!id.matches("[a-zA-Z0-9_-]{1,100}") || !owner.equals(entry.getString("owner")) || entry.getString("title").length() > 120 || entry.getString("body").length() > 300000) throw new Exception("Invalid entry");
            JSONArray media = entry.getJSONArray("media"); if (media.length() > 30) throw new Exception("Media");
            File dir = new File(new File(files, owner), id); dir.mkdirs(); JSONArray stored = new JSONArray();
            java.util.ArrayList<File> created = new java.util.ArrayList<>();
            try {
                for (int i=0;i<media.length();i++) { JSONObject m=media.getJSONObject(i); byte[] bytes=decode(m); File f=new File(dir,UUID.randomUUID().toString()); try(FileOutputStream out=new FileOutputStream(f)){out.write(bytes);} created.add(f); JSONObject item=new JSONObject(m.toString()); item.remove("data"); item.put("local",f.getName()); stored.put(item); }
                entry.put("media",stored); ContentValues row=new ContentValues(); row.put("owner",owner);row.put("id",id);row.put("body",entry.toString());row.put("updated",entry.getLong("updated"));
                if(db.insertWithOnConflict("entries",null,row,SQLiteDatabase.CONFLICT_REPLACE)<0)throw new Exception("Save");
                File[] old=dir.listFiles(); if(old!=null)for(File f:old)if(!created.contains(f))f.delete();
            } catch(Exception e){for(File f:created)f.delete();throw e;}
            return reply.put("ok",true);
        }
        JSONArray entries=new JSONArray();
        try(Cursor c=db.rawQuery(op.equals("get")?"SELECT body FROM entries WHERE owner=? AND id=?":"SELECT body FROM entries WHERE owner=? ORDER BY updated DESC",op.equals("get")?new String[]{owner,id}:new String[]{owner})){
            while(c.moveToNext()){JSONObject entry=new JSONObject(c.getString(0));
                if(op.equals("get")){JSONArray media=entry.getJSONArray("media"); for(int i=0;i<media.length();i++){JSONObject m=media.getJSONObject(i); File f=new File(new File(new File(files,owner),id),m.getString("local")); byte[] bytes=new byte[(int)f.length()];try(FileInputStream input=new FileInputStream(f)){int n=0,r;while(n<bytes.length&&(r=input.read(bytes,n,bytes.length-n))>0)n+=r;}m.remove("local");m.put("data",Base64.encodeToString(bytes,Base64.NO_WRAP));}return reply.put("owner",owner).put("entry",entry);}
                entry.put("media",new JSONArray());entries.put(entry);
            }
        }
        return reply.put("owner",owner).put("items",entries);
    }
    private byte[] decode(JSONObject media) throws Exception {
        String mime=media.getString("mime"),data=media.getString("data");
        if(!mime.matches("image/(jpeg|png|webp|gif)|video/(mp4|webm)|audio/(mpeg|mp4|wav|ogg|midi|flac)|application/(octet-stream|json|zip)|application/pdf|text/(plain|csv|markdown)|application/vnd\\..+|application/msword")||data.length()>34*1024*1024)throw new Exception("Unsupported media");
        byte[] bytes=Base64.decode(data,Base64.DEFAULT);if(bytes.length>24*1024*1024)throw new Exception("Too large");return bytes;
    }
    private String safeExtension(String mime){return mime.equals("application/pdf")?".pdf":mime.equals("image/jpeg")?".jpg":mime.equals("image/png")?".png":mime.equals("video/mp4")?".mp4":mime.equals("video/webm")?".webm":mime.equals("application/zip")?".zip":".bin";}
    private void erase(File f){File[] children=f.listFiles();if(children!=null)for(File c:children)erase(c);f.delete();}
    void open() {
        if (reader != null) return;
        reader = new WebView(activity); reader.setBackgroundColor(android.graphics.Color.WHITE);
        reader.getSettings().setJavaScriptEnabled(true); reader.getSettings().setAllowFileAccess(false); reader.getSettings().setAllowContentAccess(false); reader.getSettings().setDomStorageEnabled(true);
        reader.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request){
                Uri uri=request.getUrl();if("exai.offline.local".equals(uri.getHost())){
                    String name=uri.getLastPathSegment(); if("index.html".equals(name)||"offline.js".equals(name)||"offline.css".equals(name)||"pdf.worker.mjs".equals(name))try{return new WebResourceResponse(name.endsWith("html")?"text/html":name.endsWith("js")?"text/javascript":"text/css","UTF-8",activity.getAssets().open("exai-offline/"+name));}catch(Exception ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){close();return true;}
            @Override public void onPageFinished(WebView view,String url){connect(view,Uri.parse("https://exai.offline.local"));}
        });
        root.addView(reader,new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT));
        reader.loadUrl("https://exai.offline.local/index.html" + (openAi ? "#ai" : "")); openAi = false;
    }
    boolean close(){if(reader==null)return false;WebMessagePort old=ports.remove(reader);if(old!=null)try{old.close();}catch(Exception ignored){}root.removeView(reader);reader.destroy();reader=null;return true;}
    void destroy(){close();for(WebMessagePort p:ports.values())try{p.close();}catch(Exception ignored){}worker.shutdown();quick.shutdown();localAi.destroy();}
}
