package club.turf;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import org.json.JSONArray;

// Only packaged in the isolated .test application. The release has no test entry point.
public final class LockTest extends Main {
    private boolean started;

    @Override protected void onResume() {
        super.onResume();
        if (!started) {
            started = true;
            new Bridge().begin();
            Log.i("TurfTest", "begin");
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        try {
            Bridge bridge = new Bridge();
            JSONArray fixes = new JSONArray(bridge.read());
            int locked = 0;
            for (int i=0; i<fixes.length(); i++) {
                JSONArray point = fixes.getJSONArray(i);
                if (Math.abs(point.getDouble(0)-16.705) < .00005
                    && point.getDouble(1)>74.24305 && point.getDouble(1)<74.245
                    && point.getDouble(2)>0 && point.getDouble(2)<=35) locked++;
            }
            Log.i("TurfTest","buffered="+fixes.length()+" screenOff="+locked+" status="+bridge.status());
            bridge.stop();
        } catch (Exception e) {
            Log.e("TurfTest","read failed",e);
        }
    }
}
