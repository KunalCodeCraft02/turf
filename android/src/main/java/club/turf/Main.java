package club.turf;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.webkit.*;
import static android.Manifest.permission.*;

public class Main extends Activity {
 WebView web;
 boolean requested, awaitingAlerts;
 String pendingPreview;
 static final String HOME="https://turf-psi.vercel.app/";
 public void onCreate(Bundle b){
  super.onCreate(b);
  web=new WebView(this);
  setContentView(web);
  web.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});
  web.getSettings().setJavaScriptEnabled(true);
  web.getSettings().setDomStorageEnabled(true);
  web.getSettings().setAllowFileAccess(false);
  web.getSettings().setAllowContentAccess(false);
  web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.isForMainFrame() || !r.getUrl().toString().startsWith(HOME);}
  });
  web.addJavascriptInterface(new Bridge(),"TurfGPS");web.loadUrl(HOME);
 }
 void launch(){
  if(!requested)return;
  if(checkSelfPermission(ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED){Recorder.status="Allow precise location, then pause and resume";return;}
  if (!getSystemService(android.location.LocationManager.class).isLocationEnabled()){
    Recorder.status="Enable phone location, then retry GPS";return;
  }
  try {startForegroundService(new Intent(this,Recorder.class));}catch(Exception e){Recorder.status="Open TURF to start GPS";}
 }
 public void onRequestPermissionsResult(int code,String[] names,int[] result){
  super.onRequestPermissionsResult(code,names,result);
  if(code==5)launch();
  if(code==7){
   awaitingAlerts=false;
   if(result.length>0 && result[0]==PackageManager.PERMISSION_GRANTED && pendingPreview!=null)
    HypeJob.alert(this,pendingPreview);
   pendingPreview=null;
  }
 }
 @Override protected void onResume(){
  super.onResume();
  web.onResume();
  web.evaluateJavascript("document.dispatchEvent(new Event('visibilitychange'))",null);
 }
 @Override protected void onPause(){
  web.onPause();
  CookieManager.getInstance().flush();
  super.onPause();
 }
 void halt(){requested=false;stopService(new Intent(this,Recorder.class));}
 byte[] export;
 boolean afterSaveShare;
 public void onActivityResult(int code,int result,Intent data){
  if(code!=17||result!=RESULT_OK||data==null||export==null){export=null;return;}
  android.net.Uri uri=data.getData();
  try(java.io.OutputStream out=getContentResolver().openOutputStream(uri)){out.write(export);}
  catch(Exception e){android.widget.Toast.makeText(this,"Unable to save card",0).show();return;}
  finally{export=null;}
  if(afterSaveShare)startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),"Share card"));
 }
 class Bridge {
  @JavascriptInterface public void hype(boolean enabled){runOnUiThread(()->{
   awaitingAlerts=enabled && Build.VERSION.SDK_INT>=33 && checkSelfPermission(POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED;
   if(awaitingAlerts)
    requestPermissions(new String[]{POST_NOTIFICATIONS},7);
   HypeJob.schedule(Main.this,enabled);
  });}
  @JavascriptInterface public void hypeAlert(String text){
   if(text!=null && text.length()<300)runOnUiThread(()->{if(awaitingAlerts)pendingPreview=text;else HypeJob.alert(Main.this,text);});
  }
  @JavascriptInterface public void savePng(String png,boolean download){
   if(png.length()>4000000)return;
   runOnUiThread(()->{
    export=android.util.Base64.decode(png,0);afterSaveShare=!download;
    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/png").putExtra(Intent.EXTRA_TITLE,"Turf.png"),17);
   });
  }

  @JavascriptInterface public void begin(){runOnUiThread(()->{
   requested=true;Recorder.startBuffer();
   if(checkSelfPermission(ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED && (Build.VERSION.SDK_INT<33 || checkSelfPermission(POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED))launch();
   else requestPermissions(Build.VERSION.SDK_INT>=33?new String[]{ACCESS_COARSE_LOCATION,ACCESS_FINE_LOCATION,POST_NOTIFICATIONS}:new String[]{ACCESS_COARSE_LOCATION,ACCESS_FINE_LOCATION},5);
  });}
  @JavascriptInterface public String read(){return Recorder.drain();}
  @JavascriptInterface public String status(){return Recorder.status;}
  @JavascriptInterface public void stop(){runOnUiThread(()->halt());}
 }
 public void onDestroy(){halt();web.destroy();super.onDestroy();}
}
