package club.turf;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.os.*;
import android.webkit.CookieManager;
import java.net.*;
import java.io.*;
import org.json.JSONObject;

public final class HypeJob extends JobService {
    private static final int JOB = 704;
    private static final String CHANNEL = "hype";
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private volatile boolean stopped;

    static void schedule(Context context, boolean enabled) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        jobs.cancel(JOB);
        if (!enabled) {
            context.getSystemService(NotificationManager.class).cancel(JOB);
            return;
        }
        jobs.schedule(new JobInfo.Builder(JOB,new ComponentName(context,HypeJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(60*60*1000L)
            .setPersisted(true).build());
    }

    static void alert(Context context, String message) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled() ||
            context.getSystemService(JobScheduler.class).getPendingJob(JOB)==null) return;
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"HYPE progress",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(context, JOB,new Intent(context,Main.class),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        manager.notify(JOB,new Notification.Builder(context,CHANNEL)
            .setContentTitle("TURF / HYPE").setSmallIcon(R.drawable.gps)
            .setContentText(message).setStyle(new Notification.BigTextStyle().bigText(message))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setColor(0xffb7ff00)
            .setContentIntent(open).setAutoCancel(true).build());
    }

    @Override public boolean onStartJob(JobParameters params) {
        String cookie = CookieManager.getInstance().getCookie(Main.HOME);
        if(cookie==null || !cookie.contains("turf=") ||
            !getSystemService(NotificationManager.class).areNotificationsEnabled()) return false;
        stopped=false;
        new Thread(()->{
            HttpURLConnection connection=null;
            try {
                connection=(HttpURLConnection)new URL(Main.HOME+"api/hype").openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(20000);
                connection.setDoOutput(true);
                connection.setRequestProperty("X-Turf","1");
                connection.setRequestProperty("Content-Type","application/json");
                connection.setRequestProperty("Cookie",cookie);
                try(OutputStream out=connection.getOutputStream()){
                    out.write("{\"check\":true}".getBytes("UTF-8"));
                }
                if(connection.getResponseCode()!=200)return;
                try(BufferedReader reader=new BufferedReader(new InputStreamReader(connection.getInputStream(),"UTF-8"))){
                    JSONObject feed=new JSONObject(reader.readLine());
                    if(!feed.optBoolean("fresh"))return;
                    JSONObject card=feed.getJSONArray("cards").getJSONObject(0);
                    String text=card.getString("caption")+" · "+card.getString("fact");
                    UI.post(()->{
                        if(!stopped && cookie.equals(CookieManager.getInstance().getCookie(Main.HOME)))alert(this,text);
                    });
                }
            }catch(Exception ignored){
                // Offline or signed out. The next scheduled run can retry.
            }finally{
                if(connection!=null)connection.disconnect();
                UI.post(()->{if(!stopped)jobFinished(params,false);});
            }
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){stopped=true;return false;}
}
