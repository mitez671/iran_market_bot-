package ir.rasadbazar.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.GZIPInputStream;

public class MainActivity extends Activity {
    private WebView web;
    private static final String STORE_FILE = "update_data.js";
    private static final int MAX_BYTES = 8 * 1024 * 1024;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(0xFF080C1A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDefaultTextEncodingName("utf-8");
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        setContentView(web);
        web.loadUrl("file:///android_asset/index_standalone.html");
    }

    /** پل جاوااسکریپت: دریافت فایل داده‌ی به‌روز (بدون محدودیت CORS) و ذخیره‌ی آن روی گوشی */
    public class Bridge {
        @JavascriptInterface
        public String fetchText(String url) {
            HttpURLConnection c = null;
            try {
                if (url == null || !url.startsWith("https://raw.githubusercontent.com/mitez671/iran_market_bot-/")) {
                    return "ERR:نشانی دریافت داده مجاز نیست";
                }
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(20000);
                c.setReadTimeout(60000);
                c.setInstanceFollowRedirects(true);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36");
                c.setRequestProperty("Accept", "text/plain,*/*");
                c.setRequestProperty("Accept-Encoding", "gzip");
                int code = c.getResponseCode();
                if (code != 200) return "ERR:خطای سرور (" + code + ")";
                InputStream in = c.getInputStream();
                if ("gzip".equalsIgnoreCase(c.getContentEncoding())) in = new GZIPInputStream(in);
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n, total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_BYTES) { in.close(); return "ERR:حجم پاسخ سرور زیاد است"; }
                    bo.write(buf, 0, n);
                }
                in.close();
                return new String(bo.toByteArray(), "UTF-8");
            } catch (Exception e) {
                String m = e.getMessage();
                return "ERR:" + ((m == null || m.isEmpty()) ? "اتصال به اینترنت برقرار نشد" : m);
            } finally {
                if (c != null) c.disconnect();
            }
        }

        @JavascriptInterface
        public void saveData(String text) {
            if (text == null || text.length() > MAX_BYTES) return;
            FileOutputStream o = null;
            try {
                o = new FileOutputStream(new File(getFilesDir(), STORE_FILE));
                o.write(text.getBytes("UTF-8"));
            } catch (Exception e) {
                // بی‌صدا: داده‌ی نسخه‌ی داخل برنامه دست‌نخورده می‌ماند
            } finally {
                if (o != null) try { o.close(); } catch (Exception e) { }
            }
        }

        @JavascriptInterface
        public String loadData() {
            FileInputStream in = null;
            try {
                File f = new File(getFilesDir(), STORE_FILE);
                if (!f.exists() || f.length() <= 0 || f.length() > MAX_BYTES) return "";
                in = new FileInputStream(f);
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n, total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_BYTES) return "";
                    bo.write(buf, 0, n);
                }
                return new String(bo.toByteArray(), "UTF-8");
            } catch (Exception e) {
                return "";
            } finally {
                if (in != null) try { in.close(); } catch (Exception e) { }
            }
        }
    }

    @Override
    public void onBackPressed() {
        finish();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
