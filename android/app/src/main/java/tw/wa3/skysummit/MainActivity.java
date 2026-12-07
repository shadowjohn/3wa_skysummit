package tw.wa3.skysummit;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

public final class MainActivity extends Activity implements SensorEventListener {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String NETWORK_HOST = "network.skysummit.local";
    private static final String ORIGIN = "https://" + HOST;
    private static final String URL = ORIGIN + "/index.html";
    private static final long GPS_INTERVAL = 5000L;
    private static final int RUNTIME_PERMISSIONS = 31;
    private static final Map<String,String> APP_FILES = Map.ofEntries(
        Map.entry("/index.html","text/html"), Map.entry("/style.css","text/css"),
        Map.entry("/app.mjs","text/javascript"), Map.entry("/logic.mjs","text/javascript"),
        Map.entry("/map.mjs","text/javascript"), Map.entry("/terrain.mjs","text/javascript"), Map.entry("/stars.mjs","text/javascript"),
        Map.entry("/vendor/astronomy.browser.min.js","text/javascript"),
        Map.entry("/art/cover.webp","image/webp"), Map.entry("/art/icon.png","image/png")
    );
    private static final Map<String,String> NETWORK_FILES = Map.ofEntries(
        Map.entry("/network.html","text/html"), Map.entry("/network.css","text/css"), Map.entry("/network.mjs","text/javascript"),
        Map.entry("/logic.mjs","text/javascript"), Map.entry("/map.mjs","text/javascript"), Map.entry("/terrain.mjs","text/javascript")
    );
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private WebMessagePort port;
    private SensorManager sensors;
    private Sensor rotation;
    private LocationManager locationManager;
    private final float[] matrix = new float[9];
    private boolean active, started, wantsGps, tracking, permissionPending, permissionAsked;
    private long lastEvent, lastFixAt;
    private Location bestFix;
    private float declination;
    private boolean trueNorth;
    private String gpsState;
    private final LocationListener fixListener = this::onFix;

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        getWindow().setStatusBarColor(Color.rgb(16,14,27));
        getWindow().setNavigationBarColor(Color.rgb(16,14,27));
        sensors = getSystemService(SensorManager.class);
        locationManager = getSystemService(LocationManager.class);
        if (sensors != null) {
            rotation = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (rotation == null) rotation = sensors.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16,14,27));
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false); // only the native foreground provider sees exact fixes
        settings.setDomStorageEnabled(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString()+" SkySummit/"+BuildConfig.VERSION_NAME+
            " (+https://github.com/shadowjohn/3wa_skysummit)");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && !URL.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost(), scheme = uri.getScheme();
                if(!"https".equals(scheme)||uri.getPort()!=-1)return missing();
                if(!HOST.equals(host)&&!NETWORK_HOST.equals(host)){
                    return "3wa.tw".equals(host)||"tile.openstreetmap.org".equals(host)?null:missing();
                }
                if(!"GET".equals(request.getMethod()))return missing();
                String path = uri.getEncodedPath();
                boolean network = NETWORK_HOST.equals(host);
                String mime = (network?NETWORK_FILES:APP_FILES).get(path);
                if (mime == null) return missing();
                try {
                    Map<String,String> headers=network
                        ? Map.of("X-Content-Type-Options","nosniff","Cache-Control","no-store",
                            "Permissions-Policy","camera=(), microphone=(), geolocation=()")
                        : Map.of("X-Content-Type-Options","nosniff","Cache-Control","no-store",
                            "Permissions-Policy","camera=(self), microphone=(), geolocation=()");
                    return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8",
                        200, "OK", headers, getAssets().open(path.substring(1)));
                } catch(IOException ignored) { return missing(); }
            }
            @Override public void onPageFinished(WebView view, String url) {
                if(!URL.equals(url)||port!=null)return;
                WebMessagePort[] channel = web.createWebMessageChannel();
                port=channel[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort source,WebMessage message){onCommand(message.getData());}
                });
                web.postWebMessage(new WebMessage("skysummit-native-v2",new WebMessagePort[]{channel[1]}),Uri.parse(ORIGIN));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] kinds=request.getResources();
                Uri origin=request.getOrigin();
                if(active&&HOST.equals(origin.getHost())&&"https".equals(origin.getScheme())&&origin.getPort()==-1&&has(Manifest.permission.CAMERA)
                    &&Arrays.equals(kinds,new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE})){
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                }else request.deny();
            }
        });
        web.loadUrl(URL);
    }
    private void onCommand(String message){
        if(message==null)return;
        switch(message){
            case "startup":
                if(started)return;
                started=true;wantsGps=true;requestAccess(true,true);break;
            case "gps:on": wantsGps=true;requestAccess(true,false);break;
            case "gps:off": wantsGps=false;stopLocation();bestFix=null;trueNorth=false;sendGps("off");break;
            case "camera:on": requestAccess(false,true);break;
            default: break;
        }
    }
    private boolean has(String permission){return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;}
    private boolean hasLocation(){return has(Manifest.permission.ACCESS_FINE_LOCATION)||has(Manifest.permission.ACCESS_COARSE_LOCATION);}
    private void requestAccess(boolean gps,boolean camera){
        if(permissionPending)return;
        List<String> requested=new ArrayList<>();
        if(gps&&!hasLocation()){
            requested.add(Manifest.permission.ACCESS_FINE_LOCATION);
            requested.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if(camera&&!has(Manifest.permission.CAMERA))requested.add(Manifest.permission.CAMERA);
        permissionAsked=true;
        if(!requested.isEmpty()){
            permissionPending=true;
            requestPermissions(requested.toArray(new String[0]),RUNTIME_PERMISSIONS);
        }else{sendState();startLocation();}
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        if(code==RUNTIME_PERMISSIONS){permissionPending=false;sendState();startLocation();}
    }
    private void send(String text){
        if(port!=null)try{port.postMessage(new WebMessage(text));}catch(IllegalStateException ignored){}
    }
    private void sendState(){
        send("{\"type\":\"state\",\"foreground\":"+active+",\"camera\":"+has(Manifest.permission.CAMERA)+
            ",\"permissionAsked\":"+permissionAsked+",\"sensor\":"+(rotation!=null)+"}");
    }
    private void sendGps(String state){
        if(state.equals(gpsState))return;
        gpsState=state;
        send("{\"type\":\"gps-status\",\"state\":"+JSONObject.quote(state)+"}");
    }
    private void startLocation(){
        if(!active||!started||!wantsGps||permissionPending||tracking)return;
        if(!hasLocation()){sendGps("denied");trueNorth=false;return;}
        if(locationManager==null){sendGps("disabled");return;}
        List<String> providers=new ArrayList<>();
        if(has(Manifest.permission.ACCESS_FINE_LOCATION))providers.add(LocationManager.GPS_PROVIDER);
        providers.add(LocationManager.NETWORK_PROVIDER);
        bestFix=null;lastFixAt=0;gpsState=null;
        for(String provider:providers){
            try{
                if(!locationManager.isProviderEnabled(provider))continue;
                locationManager.requestLocationUpdates(provider,GPS_INTERVAL,0f,fixListener,Looper.getMainLooper());
                tracking=true;
                Location last=locationManager.getLastKnownLocation(provider);
                if(last!=null&&SystemClock.elapsedRealtimeNanos()-last.getElapsedRealtimeNanos()<15_000_000_000L)onFix(last);
            }catch(IllegalArgumentException|SecurityException ignored){}
        }
        if(!tracking){sendGps("disabled");return;}
        if(bestFix==null)sendGps("waiting");
        handler.removeCallbacks(locationTick);
        handler.postDelayed(locationTick,GPS_INTERVAL);
    }
    private final Runnable locationTick=new Runnable(){
        @Override public void run(){
            if(!active||!tracking)return;
            if(lastFixAt!=0&&SystemClock.elapsedRealtime()-lastFixAt>=20000){trueNorth=false;sendGps("stale");}
            handler.postDelayed(this,GPS_INTERVAL);
        }
    };
    private void onFix(Location fix){
        if(!active||!wantsGps||fix==null||!fix.hasAccuracy()||!Float.isFinite(fix.getAccuracy()))return;
        final long t=SystemClock.elapsedRealtime(), age=(SystemClock.elapsedRealtimeNanos()-fix.getElapsedRealtimeNanos())/1_000_000;
        if(age>20000)return;
        // Prefer a recent, precise GPS fix over wider network coverage. Don't churn the UI faster than five seconds.
        if(bestFix!=null&&t-lastFixAt<10000&&fix.getAccuracy()>Math.max(25,bestFix.getAccuracy()*1.5))return;
        if(bestFix!=null&&t-lastFixAt<4500&&fix.getAccuracy()>=bestFix.getAccuracy()*.5f)return;
        bestFix=fix;lastFixAt=t;gpsState=null;
        double lat=fix.getLatitude(),lon=fix.getLongitude(),alt=fix.hasAltitude()?fix.getAltitude():0;
        if(!Double.isFinite(lat)||!Double.isFinite(lon)||!Double.isFinite(alt))return;
        declination=new GeomagneticField((float)lat,(float)lon,(float)alt,System.currentTimeMillis()).getDeclination();
        trueNorth=Float.isFinite(declination);
        send("{\"type\":\"position\",\"latitude\":"+lat+",\"longitude\":"+lon+",\"height\":"+alt+",\"accuracy\":"+fix.getAccuracy()+"}");
    }
    private void stopLocation(){
        handler.removeCallbacks(locationTick);
        if(tracking&&locationManager!=null)locationManager.removeUpdates(fixListener);
        tracking=false;
    }
    private static WebResourceResponse missing(){
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Map.of(),new ByteArrayInputStream(new byte[0]));
    }
    @Override protected void onResume(){
        super.onResume();active=true;
        if(rotation!=null)sensors.registerListener(this,rotation,SensorManager.SENSOR_DELAY_GAME);
        if(web!=null)web.onResume();
        sendState();startLocation();
    }
    @Override protected void onPause(){
        active=false;sendState();stopLocation();
        if(sensors!=null)sensors.unregisterListener(this);
        if(web!=null)web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy(){
        stopLocation();
        if(port!=null){port.close();port=null;}
        if(web!=null){web.destroy();web=null;}
        super.onDestroy();
    }
    private static double wrap(double d){return (d%360+360)%360;}
    @Override public void onAccuracyChanged(Sensor sensor,int accuracy){}
    @Override public void onSensorChanged(SensorEvent event){
        if(!active||port==null)return;
        long now=SystemClock.uptimeMillis();
        if(now-lastEvent<48)return;
        lastEvent=now;
        SensorManager.getRotationMatrixFromVector(matrix,event.values);
        double east=-matrix[2], north=-matrix[5], up=-matrix[8];
        double azRad=Math.atan2(east,north);
        double correction=trueNorth?declination:0;
        double az=wrap(Math.toDegrees(azRad)+correction);
        double alt=Math.toDegrees(Math.atan2(up,Math.hypot(east,north)));
        double roll=Math.toDegrees(Math.atan2(matrix[6],Math.cos(azRad)*matrix[0]-Math.sin(azRad)*matrix[3]));
        double top=wrap(Math.toDegrees(Math.atan2(matrix[1],matrix[4]))+correction);
        if(!Double.isFinite(az)||!Double.isFinite(alt)||!Double.isFinite(roll))return;
        String heading=Math.hypot(matrix[1],matrix[4])>.4&&Double.isFinite(top)?Double.toString(top):"null";
        send("{\"type\":\"pose\",\"az\":"+az+",\"alt\":"+alt+",\"roll\":"+roll+",\"top\":"+heading+
            ",\"trueNorth\":"+trueNorth+",\"accuracy\":"+event.accuracy+"}");
    }
}
