package app.exgame.android.performance;

import app.exgame.android.MainActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Optional web integration. Does not alter gameplay or other apps. */
@CapacitorPlugin(name = "ExPerformance")
public class ExPerformancePlugin extends Plugin {
    @PluginMethod
    public void getStatus(PluginCall call) {
        if (!(getActivity() instanceof MainActivity)) { call.reject("Activity unavailable"); return; }
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            if (activity.isDestroyed()) { call.reject("Activity closed"); return; }
            call.resolve(activity.getExPerformanceStatus());
        });
    }

    @PluginMethod
    public void setMode(PluginCall call) {
        String mode = call.getString("mode", "auto");
        if (!("auto".equals(mode) || "balanced".equals(mode) || "game".equals(mode))) {
            call.reject("Invalid mode; use auto, balanced or game"); return;
        }
        if (!(getActivity() instanceof MainActivity)) { call.reject("Activity unavailable"); return; }
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            if (activity.isDestroyed()) { call.reject("Activity closed"); return; }
            activity.setExPerformanceMode(mode);
            call.resolve(activity.getExPerformanceStatus());
        });
    }
}
