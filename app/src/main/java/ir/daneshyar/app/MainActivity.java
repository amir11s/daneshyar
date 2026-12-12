package ir.daneshyar.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class MainActivity extends Activity {

    private static final int REQ_PICK = 1;
    private static final int REQ_CAMERA = 2;
    private static final int REQ_NOTIF = 3;
    private static final Object PENDING_LOCK = new Object();

    private WebView web;
    private String cameraFile;
    private String openScreen;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) cameraFile = state.getString("cameraFile");
        openScreen = getIntent().getStringExtra("screen");
        Notifier.createChannels(this);

        web = new WebView(this);
        web.setBackgroundColor(0xFFFFF7F0);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // فقط صفحه‌های داخلی برنامه اجازه باز شدن دارند
                return !request.getUrl().toString().startsWith("file:///android_asset/");
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("cameraFile", cameraFile);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String screen = intent.getStringExtra("screen");
        if (screen != null) {
            openScreen = screen;
            js("window.onOpenIntent && window.onOpenIntent()");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        js("window.onAppResume && window.onAppResume()");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack ? window.appBack() : false", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    private void js(String code) {
        if (web != null) web.post(() -> web.evaluateJavascript(code, null));
    }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQ_NOTIF) js("window.onAppResume && window.onAppResume()");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == REQ_PICK) {
            if (result != RESULT_OK || data == null) return;
            List<Uri> uris = new ArrayList<>();
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
            new Thread(() -> importFiles(uris)).start();
        } else if (request == REQ_CAMERA && cameraFile != null) {
            File f = new File(FilesProvider.folder(this), cameraFile);
            cameraFile = null;
            if (result == RESULT_OK && f.length() > 0) {
                new Thread(() -> {
                    addPending(f, "عکس جزوه.jpg", "image/jpeg");
                    js("window.collectFiles && window.collectFiles()");
                }).start();
            } else {
                f.delete();
            }
        }
    }

    private void importFiles(List<Uri> uris) {
        int failed = 0;
        for (Uri uri : uris) {
            File target = null;
            try {
                String name = displayName(uri);
                String mime = getContentResolver().getType(uri);
                String ext = "";
                int dot = name.lastIndexOf('.');
                if (dot >= 0 && name.length() - dot <= 10) {
                    ext = name.substring(dot).replaceAll("[^A-Za-z0-9.]", "");
                } else if (mime != null) {
                    String e = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
                    if (e != null) ext = "." + e;
                }
                target = new File(FilesProvider.folder(this), UUID.randomUUID() + ext);
                try (InputStream in = getContentResolver().openInputStream(uri);
                     OutputStream out = new FileOutputStream(target)) {
                    if (in == null) throw new IOException("no stream");
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                if (mime == null) mime = FilesProvider.mimeOf(target.getName());
                addPending(target, name, mime);
            } catch (Exception e) {
                if (target != null) target.delete();
                failed++;
            }
        }
        if (failed > 0) toast("بعضی فایل‌ها ذخیره نشدند. حافظه گوشی را بررسی کنید.");
        js("window.collectFiles && window.collectFiles()");
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) return n;
            }
        } catch (Exception ignored) {
        }
        return "فایل";
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("app", Context.MODE_PRIVATE);
    }

    /** فایل‌های تازه تا وقتی صفحه آن‌ها را تحویل بگیرد اینجا می‌مانند */
    private void addPending(File f, String name, String mime) {
        try {
            JSONObject o = new JSONObject();
            o.put("path", f.getName());
            o.put("name", name);
            o.put("mime", mime);
            o.put("size", f.length());
            o.put("added", System.currentTimeMillis());
            if (mime.startsWith("image/")) o.put("thumb", thumbnail(f));
            synchronized (PENDING_LOCK) {
                JSONArray list = new JSONArray(prefs().getString("pending", "[]"));
                list.put(o);
                prefs().edit().putString("pending", list.toString()).apply();
            }
        } catch (JSONException ignored) {
        }
    }

    private String thumbnail(File f) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), o);
            o.inSampleSize = 1;
            while (Math.max(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= 200) o.inSampleSize *= 2;
            o.inJustDecodeBounds = false;
            Bitmap b = BitmapFactory.decodeFile(f.getPath(), o);
            if (b == null) return "";
            int angle = 0;
            try {
                int r = new ExifInterface(f.getPath())
                        .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                if (r == ExifInterface.ORIENTATION_ROTATE_90) angle = 90;
                else if (r == ExifInterface.ORIENTATION_ROTATE_180) angle = 180;
                else if (r == ExifInterface.ORIENTATION_ROTATE_270) angle = 270;
            } catch (IOException ignored) {
            }
            float scale = Math.min(1f, 240f / Math.max(b.getWidth(), b.getHeight()));
            Matrix m = new Matrix();
            m.postScale(scale, scale);
            m.postRotate(angle);
            Bitmap small = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            small.compress(Bitmap.CompressFormat.JPEG, 70, out);
            return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception | OutOfMemoryError e) {
            return "";
        }
    }

    /** توابعی که از داخل صفحه (جاوااسکریپت) صدا زده می‌شوند */
    private class Bridge {

        @JavascriptInterface
        public String loadData() {
            return prefs().getString("data", "");
        }

        @JavascriptInterface
        public void saveData(String json) {
            prefs().edit().putString("data", json).apply();
        }

        @JavascriptInterface
        public void syncAlarms(String json) {
            Notifier.sync(getApplicationContext(), json);
        }

        @JavascriptInterface
        public void notifyNow(String id, String title, String body, String channel, String screen) {
            Notifier.show(getApplicationContext(), id, title, body, channel, screen);
        }

        @JavascriptInterface
        public boolean notificationsAllowed() {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            return nm.areNotificationsEnabled();
        }

        @JavascriptInterface
        public void requestNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED
                        && !prefs().getBoolean("askedNotif", false)) {
                    prefs().edit().putBoolean("askedNotif", true).apply();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                } else if (!notificationsAllowed()) {
                    openNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            Intent i;
            if (Build.VERSION.SDK_INT >= 26) {
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            } else {
                i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName()));
            }
            try {
                startActivity(i);
            } catch (ActivityNotFoundException e) {
                toast("لطفاً از تنظیمات گوشی اعلان‌ها را فعال کنید.");
            }
        }

        @JavascriptInterface
        public String takeOpenScreen() {
            String s = openScreen;
            openScreen = null;
            return s == null ? "" : s;
        }

        @JavascriptInterface
        public String takePendingFiles() {
            synchronized (PENDING_LOCK) {
                String list = prefs().getString("pending", "[]");
                prefs().edit().remove("pending").apply();
                return list;
            }
        }

        @JavascriptInterface
        public void pickFiles(boolean imagesOnly) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(imagesOnly ? "image/*" : "*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(i, REQ_PICK);
                } catch (ActivityNotFoundException e) {
                    toast("برنامه‌ای برای انتخاب فایل پیدا نشد.");
                }
            });
        }

        @JavascriptInterface
        public void takePhoto() {
            runOnUiThread(() -> {
                cameraFile = UUID.randomUUID() + ".jpg";
                Uri uri = FilesProvider.uriFor(cameraFile, null);
                Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                i.putExtra(MediaStore.EXTRA_OUTPUT, uri);
                i.setClipData(ClipData.newRawUri("", uri));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                try {
                    startActivityForResult(i, REQ_CAMERA);
                } catch (ActivityNotFoundException e) {
                    toast("دوربین در دسترس نیست.");
                }
            });
        }

        @JavascriptInterface
        public void openFile(String path, String mime, String name) {
            send(path, mime, name, false);
        }

        @JavascriptInterface
        public void shareFile(String path, String mime, String name) {
            send(path, mime, name, true);
        }

        private void send(String path, String mime, String name, boolean share) {
            runOnUiThread(() -> {
                File f = new File(FilesProvider.folder(MainActivity.this), new File(path).getName());
                if (!f.exists()) {
                    toast("فایل پیدا نشد.");
                    return;
                }
                // پسوند را به نام دلخواه کاربر اضافه می‌کنیم
                String stored = f.getName();
                int dot = stored.lastIndexOf('.');
                String ext = dot >= 0 ? stored.substring(dot) : "";
                String display = name.toLowerCase().endsWith(ext.toLowerCase()) ? name : name + ext;
                Uri uri = FilesProvider.uriFor(stored, display);
                Intent i;
                if (share) {
                    i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri);
                    i.setClipData(ClipData.newRawUri("", uri));
                } else {
                    i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime);
                }
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivity(Intent.createChooser(i, display));
                } catch (ActivityNotFoundException e) {
                    toast("برنامه‌ای برای باز کردن این فایل نصب نیست.");
                }
            });
        }

        @JavascriptInterface
        public void deleteFile(String path) {
            new File(FilesProvider.folder(MainActivity.this), new File(path).getName()).delete();
        }
    }
}
