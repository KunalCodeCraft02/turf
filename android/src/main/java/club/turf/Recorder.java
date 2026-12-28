package club.turf;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import java.util.ArrayDeque;
import org.json.JSONArray;
import org.json.JSONException;

/** Owns the location subscription independently of WebView timers and screen state. */
public final class Recorder extends Service implements LocationListener {
    static final String STOP = "club.turf.STOP";
    private static final int ID = 4;
    private static final int CAPACITY = 86400; // up to 24 hours at 1 Hz
    private static final ArrayDeque<JSONArray> pending = new ArrayDeque<>();
    static volatile String status = "";
    private LocationManager manager;
    private boolean recording;

    static synchronized void startBuffer() {
        pending.clear();
        status = "";
    }
    static synchronized String drain() {
        JSONArray batch = new JSONArray();
        while (!pending.isEmpty()) batch.put(pending.removeFirst());
        return batch.toString();
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction())) {
            stopRecording("GPS stopped from notification");
            return START_NOT_STICKY;
        }
        if (recording) return START_NOT_STICKY;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(
            "gps", "Workout tracking", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0,
            new Intent(this, Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1,
            new Intent(this, Recorder.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification note = new Notification.Builder(this, "gps")
            .setSmallIcon(R.drawable.gps).setColor(0xffb7ff00)
            .setContentTitle("TURF is recording GPS")
            .setContentText("Tap to pause or finish your workout")
            .setCategory(Notification.CATEGORY_SERVICE)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open).setOngoing(true).setUsesChronometer(true)
            .addAction(new Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_delete),
                "Stop GPS", stop).build()).build();
        try {
            if (Build.VERSION.SDK_INT >= 29)
                startForeground(ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(ID, note);
            manager = getSystemService(LocationManager.class);
            if (!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                stopRecording("Enable phone GPS, then retry");
                return START_NOT_STICKY;
            }
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, Looper.getMainLooper());
            recording = true;
        } catch (RuntimeException e) {
            stopRecording("Open TURF and allow precise location, then retry");
        }
        return START_NOT_STICKY;
    }

    @Override public void onLocationChanged(Location fix) {
        if (!recording || fix.isFromMockProvider() || !fix.hasAccuracy()) return;
        long age = SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos();
        if (age > 15000000000L || age < -2000000000L) return;
        try {
            JSONArray entry = new JSONArray().put(fix.getLatitude()).put(fix.getLongitude())
                .put(fix.getAccuracy()).put(fix.getTime());
            synchronized (Recorder.class) {
                if (pending.size() >= CAPACITY) pending.removeFirst();
                pending.addLast(entry);
                status = "";
            }
        } catch (JSONException ignored) { /* Ignore non-finite fixes. */ }
    }

    @Override public void onProviderDisabled(String provider) { status = "Enable GPS"; }
    @Override public void onProviderEnabled(String provider) { status = ""; }
    @Override public void onStatusChanged(String provider, int value, Bundle extras) {}

    private void unsubscribe() {
        recording = false;
        if (manager != null) manager.removeUpdates(this);
    }
    private void stopRecording(String message) {
        status = message;
        unsubscribe();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
    @Override public void onDestroy() {
        unsubscribe();
        super.onDestroy();
    }
}
