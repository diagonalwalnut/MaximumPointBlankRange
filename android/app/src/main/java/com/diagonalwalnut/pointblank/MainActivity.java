package com.diagonalwalnut.pointblank;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Shows the calculator, which is packed inside the app, and lends it the few things a web page can't do here. */
public class MainActivity extends Activity {
    // Saved rifles are stored under this address. Changing it would leave everyone's data behind.
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private static final int SAVE = 1, OPEN = 2;

    private WebView web;
    private String backup; // waiting for the person to choose where to save it
    private ValueCallback<Uri[]> chosen;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) backup = state.getString("backup");

        WebViewAssetLoader files = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.page));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return files.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true; // one page, no links out
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> result, FileChooserParams p) {
                if (chosen != null) chosen.onReceiveValue(null);
                chosen = result;
                // Any type: file apps disagree on what a .json file is.
                ask(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
                return true;
            }
        });

        layOut();
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        web.loadUrl(HOME);
    }

    /** Page in the middle, with strips behind the status bar and above the navigation bar or keyboard. */
    private void layOut() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(getColor(R.color.page));
        View top = new View(this), bottom = new View(this);
        top.setBackgroundColor(getColor(R.color.hot));
        root.addView(top, new LinearLayout.LayoutParams(-1, 0));
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(bottom, new LinearLayout.LayoutParams(-1, 0));
        setContentView(root);
        if (Build.VERSION.SDK_INT < 30) return; // the system keeps the page clear of the bars

        getWindow().setDecorFitsSystemWindows(false);
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int darkStatus = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS, darkNav = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        getWindow().getInsetsController().setSystemBarsAppearance(darkStatus | (night ? 0 : darkNav), darkStatus | darkNav);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets keys = in.getInsets(WindowInsets.Type.ime());
            height(top, bars.top);
            height(bottom, Math.max(bars.bottom, keys.bottom));
            root.setPadding(bars.left, 0, bars.right, 0);
            return WindowInsets.CONSUMED;
        });
    }

    private static void height(View v, int px) {
        v.getLayoutParams().height = px;
        v.requestLayout();
    }

    /** Back closes an open dialog first, then leaves the app. */
    private void back() {
        web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d)d.close();return!!d})()",
                closed -> { if (!"true".equals(closed)) finish(); });
    }

    @Override
    @SuppressWarnings({"deprecation", "GestureBackNavigation"}) // Android 12 and older; newer ones use the callback above
    public void onBackPressed() {
        back();
    }

    private void ask(Intent i, int code) {
        try {
            startActivityForResult(i, code);
        } catch (ActivityNotFoundException e) {
            onActivityResult(code, RESULT_CANCELED, null);
            toast(R.string.no_files_app);
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == OPEN && chosen != null) {
            chosen.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chosen = null;
        } else if (code == SAVE) {
            if (uri != null && backup != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(backup.getBytes(StandardCharsets.UTF_8));
                    toast(R.string.saved);
                } catch (IOException | RuntimeException e) {
                    toast(R.string.not_saved);
                }
            }
            backup = null;
        }
    }

    private void toast(int text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("backup", backup);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Called from js/app.js as window.AndroidApp. */
    private class Bridge {
        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                backup = text;
                ask(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE);
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Range card", text)));
        }
    }
}
