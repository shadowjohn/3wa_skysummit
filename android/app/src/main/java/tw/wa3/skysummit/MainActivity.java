package tw.wa3.skysummit;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;

public final class MainActivity extends Activity implements SensorEventListener {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String URL = ORIGIN + "/index.html";
    private static final int LOCATION = 31;
    private static final Map<String,String> FILES = Map.ofEntries(
        Map.entry("/index.html","text/html"), Map.entry("/style.css","text/css"),
        Map.entry("/app.mjs","text/javascript"), Map.entry("/logic.mjs","text/javascript"),
        Map.entry("/map.mjs","text/javascript"), Map.entry("/terrain.mjs","text/javascript"),
        Map.entry("/vendor/astronomy.browser.min.js","text/javascript"),
        Map.entry("/art/cover.webp","image/webp"), Map.entry("/art/icon.png","image/png")
    );
    private WebView web;
    private SensorManager sensors;
    private Sensor rotation;
    private final float[] matrix = new float[9];
    private boolean ready;
    private long lastEvent;
    private GeolocationPermissions.Callback locationCallback;

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        getWindow().setStatusBarColor(Color.rgb(16,14,27));
        getWindow().setNavigationBarColor(Color.rgb(16,14,27));
        sensors = getSystemService(SensorManager.class);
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
        settings.setGeolocationEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setSupportMultipleWindows(false);
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && !URL.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!HOST.equals(uri.getHost())) {
                    return "https".equals(uri.getScheme()) ? null : missing();
                }
                if (!"https".equals(uri.getScheme()) || uri.getPort()!=-1 || !"GET".equals(request.getMethod())) return missing();
                String path = uri.getEncodedPath();
                String mime = FILES.get(path);
                // No file URLs, no directory listing, no URL to native method bridge.
                if ("/config.local.mjs".equals(path)) return text("text/javascript", "export const cesiumPublicToken = '';");
                if (mime == null) return missing();
                try {
                    return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8",
                        200, "OK", Map.of("X-Content-Type-Options","nosniff","Cache-Control","no-store"), getAssets().open(path.substring(1)));
                } catch(IOException ignored) { return missing(); }
            }
            @Override public void onPageFinished(WebView view, String url) {
                ready = URL.equals(url);
                if (ready) web.evaluateJavascript("window.skyNativeRotationAvailable="+(rotation!=null), null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!ORIGIN.equals(origin)) { callback.invoke(origin, false, false); return; }
                if (hasLocation()) { callback.invoke(origin,true,false);return; }
                if (locationCallback != null) { callback.invoke(origin,false,false);return; }
                locationCallback = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION);
            }
        });
        web.loadUrl(URL);
    }
    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if(code==LOCATION && locationCallback!=null){
            locationCallback.invoke(ORIGIN,hasLocation(),false);
            locationCallback=null;
        }
    }
    private static WebResourceResponse text(String mime,String data) {
        return new WebResourceResponse(mime,"UTF-8",new ByteArrayInputStream(data.getBytes(StandardCharsets.UTF_8)));
    }
    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Map.of(),
            new ByteArrayInputStream(new byte[0]));
    }
    @Override protected void onResume() {
        super.onResume();
        if(rotation!=null) sensors.registerListener(this,rotation,SensorManager.SENSOR_DELAY_GAME);
        if(web!=null)web.onResume();
    }
    @Override protected void onPause() {
        if(sensors!=null)sensors.unregisterListener(this);
        if(web!=null)web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy() {
        ready=false;
        if(locationCallback!=null){locationCallback.invoke(ORIGIN,false,false);locationCallback=null;}
        if(web!=null){web.destroy();web=null;}
        super.onDestroy();
    }
    @Override public void onAccuracyChanged(Sensor sensor,int accuracy) {}
    @Override public void onSensorChanged(SensorEvent event) {
        if(!ready||web==null)return;
        long now=SystemClock.uptimeMillis();
        if(now-lastEvent<48)return;
        lastEvent=now;
        SensorManager.getRotationMatrixFromVector(matrix,event.values);
        // Android ENU uses magnetic north; the view uses the back-camera ray, minus device Z.
        double east=-matrix[2], north=-matrix[5], up=-matrix[8];
        double az=(Math.toDegrees(Math.atan2(east,north))+360)%360;
        double alt=Math.toDegrees(Math.atan2(up,Math.hypot(east,north)));
        if(Double.isFinite(az)&&Double.isFinite(alt)){
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('skysummit-pose',{detail:{az:"+az+",alt:"+alt+"}}));",null);
        }
    }
}
