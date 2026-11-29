package com.velcine.app;

import android.app.UiModeManager;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean cachedIsTv = false;
    private String cachedAppVersion = "1.0.0";
    private volatile boolean imeInputActive = false;

    private boolean detectTelevisionMode() {
        try {
            UiModeManager uiModeManager = (UiModeManager) getSystemService(Context.UI_MODE_SERVICE);
            if (uiModeManager != null && uiModeManager.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) {
                return true;
            }
        } catch (Exception ignored) {
        }
        try {
            PackageManager pm = getPackageManager();
            if (pm != null && (
                pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) ||
                pm.hasSystemFeature(PackageManager.FEATURE_TELEVISION)
            )) {
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private String resolveAppVersion() {
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pInfo != null && pInfo.versionName != null) {
                return pInfo.versionName;
            }
        } catch (Exception ignored) {
        }
        return "1.0.0";
    }

    private void injectNativeMetaIntoWebView() {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            WebView webView = getBridge().getWebView();
            final String safeVer = cachedAppVersion.replace("\"", "").replace("'", "");
            final String script =
                "window.__VELCINE_NATIVE__ = { platform: 'android', isTv: " +
                (cachedIsTv ? "true" : "false") +
                ", appVersion: '" + safeVer + "' };" +
                "if (" + (cachedIsTv ? "true" : "false") + " && document && document.documentElement) {" +
                "  document.documentElement.setAttribute('data-device', 'tv');" +
                "}";
            webView.post(() -> webView.evaluateJavascript(script, null));
        } catch (Exception ignored) {
        }
    }

    public class VelCineNativeBridge {
        @JavascriptInterface
        public String getNativeMetaJson() {
            String safeVer = cachedAppVersion.replace("\"", "").replace("'", "");
            return "{\"platform\":\"android\",\"isTv\":" + (cachedIsTv ? "true" : "false") + ",\"appVersion\":\"" + safeVer + "\"}";
        }

        @JavascriptInterface
        public void setImeInputActive(boolean active) {
            imeInputActive = active;
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VelCinePipPlugin.class);
        super.onCreate(savedInstanceState);
        cachedIsTv = detectTelevisionMode();
        cachedAppVersion = resolveAppVersion();

        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().addJavascriptInterface(new VelCineNativeBridge(), "VelCineNativeBridge");
            }
        } catch (Exception ignored) {
        }
        injectNativeMetaIntoWebView();
    }

    @Override
    public void onStart() {
        super.onStart();
        injectNativeMetaIntoWebView();
    }

    @Override
    public void onResume() {
        super.onResume();
        injectNativeMetaIntoWebView();
    }

    private static String mapTvKeyCode(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_UP:
                return "ArrowUp";
            case KeyEvent.KEYCODE_DPAD_DOWN:
                return "ArrowDown";
            case KeyEvent.KEYCODE_DPAD_LEFT:
                return "ArrowLeft";
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                return "ArrowRight";
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                return "Enter";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                return "MediaPlayPause";
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                return "MediaPlay";
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                return "MediaPause";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                return "MediaFastForward";
            case KeyEvent.KEYCODE_MEDIA_REWIND:
                return "MediaRewind";
            case KeyEvent.KEYCODE_MEDIA_STOP:
                return "MediaStop";
            default:
                return null;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (cachedIsTv && event.getAction() == KeyEvent.ACTION_DOWN) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_ESCAPE) {
                if (imeInputActive && getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().post(() ->
                        getBridge().getWebView().evaluateJavascript(
                            "window.__velcineTvKeyHandler && window.__velcineTvKeyHandler('Back');", null
                        )
                    );
                }
                return super.dispatchKeyEvent(event);
            }

            if (!imeInputActive) {
                String mappedKey = mapTvKeyCode(code);
                if (mappedKey != null && getBridge() != null && getBridge().getWebView() != null) {
                    WebView webView = getBridge().getWebView();
                    webView.post(() ->
                        webView.evaluateJavascript(
                            "window.__velcineTvKeyHandler && window.__velcineTvKeyHandler('" + mappedKey + "');",
                            null
                        )
                    );
                    return true;
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }
}
