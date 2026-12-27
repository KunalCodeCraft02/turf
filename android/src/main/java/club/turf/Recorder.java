package club.turf;
import android.app.*;
import android.content.Intent;
import android.location.*;
import android.os.*;
import org.json.JSONArray;

public class Recorder extends Service implements LocationListener {
 static JSONArray queue = new JSONArray();
 static volatile String status="";
 LocationManager manager;
 static synchronized String drain(){String s=queue.toString(); queue=new JSONArray();return s;}
 public IBinder onBind(Intent i){return null;}
 public int onStartCommand(Intent i,int flags,int start){
  if("stop".equals(i.getAction())){status="Stopped from notification";stopSelf();return START_NOT_STICKY;}
  NotificationManager nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("gps","GPS activity",NotificationManager.IMPORTANCE_LOW));
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE);
  PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Recorder.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
  startForeground(4,new Notification.Builder(this,"gps").setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("TURF is recording GPS").setContentText("Open to pause or finish").setContentIntent(open).setOngoing(true).addAction(android.R.drawable.ic_delete,"Stop GPS",stop).build());
  manager=getSystemService(LocationManager.class);
  try {manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000,0,this);}
  catch(Exception e){status="GPS unavailable";stopSelf();}
  return START_NOT_STICKY;
 }
 public void onLocationChanged(Location p){
  if(p.isFromMockProvider()||!p.hasAccuracy())return;
  synchronized(Recorder.class){
   if(queue.length()>=14400)queue.remove(0);
   try{queue.put(new JSONArray().put(p.getLatitude()).put(p.getLongitude()).put(p.getAccuracy()).put(p.getTime()));}catch(org.json.JSONException invalid){return;}
  }
 }
 public void onProviderDisabled(String s){status="Enable GPS";}
 public void onProviderEnabled(String s){status="";}
 public void onStatusChanged(String s,int n,Bundle b){}
 public void onDestroy(){if(manager!=null)manager.removeUpdates(this);super.onDestroy();}
}

