package app.exgame.android;

import com.getcapacitor.BridgeActivity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Create before Capacitor can display a foreground notification.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                "exgame_alerts_v3", "EX GAMING", NotificationManager.IMPORTANCE_HIGH);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] {0, 250, 150, 250});
            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PRIVATE);
            channel.setSound(Uri.parse("android.resource://" + getPackageName() + "/raw/exgame_notification"),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
        super.onCreate(savedInstanceState);
    }
}
