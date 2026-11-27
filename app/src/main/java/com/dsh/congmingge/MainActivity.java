package com.dsh.congmingge;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * 聪明格 · KenKen 的宿主 Activity。
 *
 * 整个游戏是一个离线单页应用（assets/index.html + app.js 等），
 * 这个类只做三件事：
 *   1. 搭一个铺满全屏的 WebView，并把状态栏/导航栏染成米色；
 *   2. 把系统返回键、以及 onPause 事件转发给页面里的 JS；
 *   3. 通过 AndroidStorage 这个 JS 接口，把页面里的键值存储落到 SharedPreferences。
 */
public class MainActivity extends Activity {

    private static final String BG = "#F3EEE3";
    private static final String GAME_URL = "file:///android_asset/index.html";

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor(BG));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            window.setNavigationBarColor(Color.parseColor(BG));
        } else {
            window.setNavigationBarColor(Color.parseColor("#173B32"));
        }
        // FLAG_KEEP_SCREEN_ON：游戏过程中不熄屏
        window.addFlags(0x80);

        // API 26+ 用 LAYOUT_STABLE | LAYOUT_FULLSCREEN | LIGHT_STATUS_BAR
        int uiFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? 0x2010 : 0x2000;
        window.getDecorView().setSystemUiVisibility(uiFlags);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor(BG));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setLongClickable(false);
        webView.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View v) {
                return true; // 屏蔽长按选中/弹菜单
            }
        });

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUserAgentString(settings.getUserAgentString() + " CongMingGe/1.0");

        webView.setWebViewClient(new WebViewClient() {
            /** 只允许加载本地 assets，其余链接一律拦下（本应用没有网络权限）。 */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith("file:///android_asset/");
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !url.startsWith("file:///android_asset/");
            }
        });

        webView.addJavascriptInterface(new StorageBridge(), "AndroidStorage");
        setContentView(webView);
        webView.loadUrl(GAME_URL);
    }

    /**
     * 返回键先问页面：页面自己处理（关弹窗、退回首页）就返回 "true"，
     * 否则才走系统默认行为退出应用。
     */
    @Override
    public void onBackPressed() {
        if (webView == null) {
            performDefaultBack();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return window.androidBack?window.androidBack():false}catch(e){return false}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"true".equals(value)) {
                            performDefaultBack();
                        }
                    }
                });
    }

    /** 包一层是为了能在内部类里调用 super（lambda/匿名类里不能直接用 super）。 */
    private void performDefaultBack() {
        super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.androidPause)window.androidPause();}catch(e){}})()", null);
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidStorage");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /**
     * 暴露给 JS 的存储接口：window.AndroidStorage.getItem / setItem / removeItem。
     * 页面里优先用它，浏览器环境下页面自己会降级到 localStorage。
     */
    public class StorageBridge {

        private final SharedPreferences prefs;

        StorageBridge() {
            prefs = getSharedPreferences("cmg_store", MODE_PRIVATE);
        }

        @JavascriptInterface
        public String getItem(String key) {
            try {
                return prefs.getString(key, null);
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface
        public void setItem(String key, String value) {
            try {
                prefs.edit().putString(key, value).apply();
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void removeItem(String key) {
            try {
                prefs.edit().remove(key).apply();
            } catch (Exception ignored) {
            }
        }
    }
}
