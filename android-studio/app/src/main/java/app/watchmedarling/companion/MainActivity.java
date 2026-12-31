package app.watchmedarling.companion;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final String APP_URL =
            "https://ais-pre-rb2nbclqgrhyfashu6gflv-843808826475.asia-east1.run.app";
    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int PERMISSIONS_REQUEST_CODE = 1002;
    private static final int LOVESPOUSE_MANUFACTURER_ID = 0xFFF0;

    // Reverse-engineered LoveSpouse / MuSe 8-byte static manufacturer data prefix
    private static final byte[] LOVESPOUSE_PREFIX = new byte[] {
        (byte) 0x6D, (byte) 0xB6, (byte) 0x43, (byte) 0xCE,
        (byte) 0x97, (byte) 0xFE, (byte) 0x42, (byte) 0x7C
    };

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private BluetoothLeAdvertiser bleAdvertiser;
    private AdvertiseCallback activeAdvertiseCallback;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setStatusBarColor(Color.parseColor("#0D0C0F"));
        getWindow().setNavigationBarColor(Color.parseColor("#0D0C0F"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0D0C0F"));
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);

        webView.addJavascriptInterface(new AndroidDarlingBridge(), "AndroidDarlingBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(
                    "(function(){if(window.AndroidDarlingBridge){var orig=navigator.vibrate&&navigator.vibrate.bind(navigator);navigator.vibrate=function(p){try{var ms=Array.isArray(p)?(p[0]||40):Number(p||40);if(ms>0)window.AndroidDarlingBridge.vibrate(ms);return true;}catch(e){return orig?orig(p):false;}};}})();",
                    null
                );
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }

            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams fileChooserParams) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE);
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        initBleAdvertiser();
        requestRuntimePermissions();
        webView.loadUrl(APP_URL);
    }

    private void initBleAdvertiser() {
        try {
            BluetoothManager btManager = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
            if (btManager != null) {
                BluetoothAdapter adapter = btManager.getAdapter();
                if (adapter != null && adapter.isEnabled()) {
                    bleAdvertiser = adapter.getBluetoothLeAdvertiser();
                }
            }
        } catch (SecurityException ignored) {
            bleAdvertiser = null;
        }
    }

    private void requestRuntimePermissions() {
        List<String> needed = new ArrayList<>();
        String[] basePerms = new String[] {
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION
        };
        for (String perm : basePerms) {
            if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
                needed.add(perm);
            }
        }
        if (Build.VERSION.SDK_INT >= 31) {
            String[] btPerms = new String[] {
                "android.permission.BLUETOOTH_CONNECT",
                "android.permission.BLUETOOTH_SCAN",
                "android.permission.BLUETOOTH_ADVERTISE"
            };
            for (String perm : btPerms) {
                if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
                    needed.add(perm);
                }
            }
        }
        if (!needed.isEmpty()) {
            requestPermissions(needed.toArray(new String[0]), PERMISSIONS_REQUEST_CODE);
        }
    }

    @SuppressLint("MissingPermission")
    private void stopAdvertisingInternal() {
        if (bleAdvertiser != null && activeAdvertiseCallback != null) {
            try {
                bleAdvertiser.stopAdvertising(activeAdvertiseCallback);
            } catch (Exception ignored) {
                // Ignore stop failures when adapter turns off
            }
        }
        activeAdvertiseCallback = null;
    }

    @SuppressLint("MissingPermission")
    private boolean startManufacturerBroadcast(int companyId, byte[] payload) {
        if (Build.VERSION.SDK_INT >= 31
                && checkSelfPermission("android.permission.BLUETOOTH_ADVERTISE")
                        != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        initBleAdvertiser();
        if (bleAdvertiser == null) return false;

        stopAdvertisingInternal();

        AdvertiseSettings settings = new AdvertiseSettings.Builder()
                .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
                .setConnectable(false)
                .setTimeout(0)
                .build();

        AdvertiseData data = new AdvertiseData.Builder()
                .setIncludeDeviceName(false)
                .setIncludeTxPowerLevel(false)
                .addManufacturerData(companyId, payload)
                .build();

        AdvertiseCallback callback = new AdvertiseCallback() {};
        try {
            bleAdvertiser.startAdvertising(settings, data, callback);
            activeAdvertiseCallback = callback;
            return true;
        } catch (Exception ignored) {
            activeAdvertiseCallback = null;
            return false;
        }
    }

    private byte[] getLoveSpouseCommandBytes(int speedLevel, int channel) {
        int spd = Math.max(0, Math.min(3, speedLevel));
        if (channel == 1) {
            if (spd == 0) return new byte[] { (byte) 0xD5, (byte) 0x96, (byte) 0x4C };
            if (spd == 1) return new byte[] { (byte) 0xD4, (byte) 0x1F, (byte) 0x5D };
            if (spd == 2) return new byte[] { (byte) 0xD7, (byte) 0x84, (byte) 0x6F };
            return new byte[] { (byte) 0xD6, (byte) 0x0D, (byte) 0x7E };
        }
        if (channel == 2) {
            if (spd == 0) return new byte[] { (byte) 0xA5, (byte) 0x11, (byte) 0x3F };
            if (spd == 1) return new byte[] { (byte) 0xA4, (byte) 0x98, (byte) 0x2E };
            if (spd == 2) return new byte[] { (byte) 0xA7, (byte) 0x03, (byte) 0x1C };
            return new byte[] { (byte) 0xA6, (byte) 0x8A, (byte) 0x0D };
        }
        // All channels (default)
        if (spd == 0) return new byte[] { (byte) 0xE5, (byte) 0x15, (byte) 0x7D };
        if (spd == 1) return new byte[] { (byte) 0xE4, (byte) 0x9C, (byte) 0x6C };
        if (spd == 2) return new byte[] { (byte) 0xE7, (byte) 0x07, (byte) 0x5E };
        return new byte[] { (byte) 0xE6, (byte) 0x8E, (byte) 0x4F };
    }

    private byte[] hexStringToBytes(String hex) {
        if (hex == null) return new byte[0];
        String clean = hex.replaceAll("[^0-9A-Fa-f]", "");
        int len = clean.length() / 2;
        byte[] out = new byte[len];
        for (int i = 0; i < len; i++) {
            out[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            if (filePathCallback == null) return;
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
    }

    @Override
    protected void onPause() {
        stopAdvertisingInternal();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        stopAdvertisingInternal();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private class AndroidDarlingBridge {
        @JavascriptInterface
        public boolean supportsBleAdvertise() {
            if (Build.VERSION.SDK_INT >= 31
                    && checkSelfPermission("android.permission.BLUETOOTH_ADVERTISE")
                            != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
            initBleAdvertiser();
            return bleAdvertiser != null;
        }

        @JavascriptInterface
        public boolean broadcastLoveSpouse(int speedLevel, int channel) {
            byte[] cmd = getLoveSpouseCommandBytes(speedLevel, channel);
            byte[] payload = new byte[LOVESPOUSE_PREFIX.length + cmd.length];
            System.arraycopy(LOVESPOUSE_PREFIX, 0, payload, 0, LOVESPOUSE_PREFIX.length);
            System.arraycopy(cmd, 0, payload, LOVESPOUSE_PREFIX.length, cmd.length);
            return startManufacturerBroadcast(LOVESPOUSE_MANUFACTURER_ID, payload);
        }

        @JavascriptInterface
        public boolean broadcastRawManufacturer(int companyId, String hexPayload) {
            byte[] payload = hexStringToBytes(hexPayload);
            if (payload.length == 0 || payload.length > 24) return false;
            return startManufacturerBroadcast(companyId & 0xFFFF, payload);
        }

        @JavascriptInterface
        public void stopBleAdvertise() {
            stopAdvertisingInternal();
        }

        @JavascriptInterface
        public void setOrientation(final String mode) {
            runOnUiThread(() -> {
                if ("vertical".equalsIgnoreCase(mode) || "portrait".equalsIgnoreCase(mode)) {
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
                } else if ("horizontal".equalsIgnoreCase(mode) || "landscape".equalsIgnoreCase(mode)) {
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                } else {
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                }
            });
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrate(int durationMs) {
            int clamped = Math.max(10, Math.min(800, durationMs));
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager manager =
                        (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (manager != null) {
                    vibrator = manager.getDefaultVibrator();
                }
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= 26) {
                    vibrator.vibrate(
                            VibrationEffect.createOneShot(
                                    clamped, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(clamped);
                }
            }
        }
    }
}
