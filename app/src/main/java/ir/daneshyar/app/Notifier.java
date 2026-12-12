package ir.daneshyar.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/** ساخت نوتیفیکیشن‌ها و زمان‌بندی آلارم‌ها */
final class Notifier {

    private static final String PREFS = "alarms";
    private static final String KEY = "list";
    /** آلارم‌هایی که هنگام خاموش بودن گوشی از دست رفته‌اند تا این مدت بعد نمایش داده می‌شوند */
    private static final long MISSED_WINDOW = 6 * 60 * 60 * 1000L;

    private static final long DUE_WINDOW = 2 * 60 * 1000L;

    private Notifier() {
    }

    static void createChannels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        String[][] channels = {
                {"events", "یادآوری رویدادها"},
                {"homework", "مهلت تکالیف"},
                {"study", "زمان مطالعه"},
        };
        for (String[] ch : channels) {
            NotificationChannel n = new NotificationChannel(ch[0], ch[1], NotificationManager.IMPORTANCE_HIGH);
            n.enableVibration(true);
            nm.createNotificationChannel(n);
        }
    }

    @SuppressWarnings("deprecation")
    static void show(Context c, String id, String title, String body, String channel, String screen) {
        createChannels(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);

        Intent open = new Intent(c, MainActivity.class);
        open.setData(Uri.parse("daneshyar://open/" + Uri.encode(id)));
        open.putExtra("screen", screen);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, id.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, channel)
                : new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH)
                .setDefaults(Notification.DEFAULT_ALL);

        b.setSmallIcon(R.drawable.ic_stat)
                .setLargeIcon(BitmapFactory.decodeResource(c.getResources(), R.drawable.logo))
                .setColor(0xFFFF6A02)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setShowWhen(true);

        nm.notify(id, 1, b.build());
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray stored(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static PendingIntent alarmIntent(Context c, JSONObject a) {
        String id = a.optString("id");
        Intent i = new Intent(c, AlarmReceiver.class);
        i.setData(Uri.parse("daneshyar://alarm/" + Uri.encode(id)));
        i.putExtra("id", id);
        i.putExtra("title", a.optString("title"));
        i.putExtra("body", a.optString("body"));
        i.putExtra("channel", a.optString("channel", "events"));
        i.putExtra("screen", a.optString("screen", "home"));
        return PendingIntent.getBroadcast(c, id.hashCode(), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void schedule(Context c, JSONObject a) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long at = a.optLong("at");
        PendingIntent pi = alarmIntent(c, a);
        boolean exact = Build.VERSION.SDK_INT < 31 || (Build.VERSION.SDK_INT >= 31 && am.canScheduleExactAlarms());
        try {
            if (exact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    /** فهرست کامل آلارم‌های آینده را جایگزین قبلی‌ها می‌کند */
    static synchronized void sync(Context c, String json) {
        JSONArray next;
        try {
            next = new JSONArray(json);
        } catch (JSONException e) {
            return;
        }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        JSONArray old = stored(c);
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < next.length(); i++) {
            JSONObject a = next.optJSONObject(i);
            if (a != null) ids.add(a.optString("id"));
        }
        JSONArray due = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < old.length(); i++) {
            JSONObject a = old.optJSONObject(i);
            if (a == null) continue;
            long late = now - a.optLong("at");
            if (!ids.contains(a.optString("id")) && late >= 0 && late < DUE_WINDOW) {
                // وقتش رسیده ولی هنوز تحویل داده نشده؛ لغو نمی‌شود
                due.put(a);
            } else {
                am.cancel(alarmIntent(c, a));
            }
        }
        for (int i = 0; i < next.length(); i++) {
            JSONObject a = next.optJSONObject(i);
            if (a != null) schedule(c, a);
        }
        for (int i = 0; i < due.length(); i++) next.put(due.optJSONObject(i));
        prefs(c).edit().putString(KEY, next.toString()).apply();
    }

    static synchronized void remove(Context c, String id) {
        JSONArray old = stored(c);
        JSONArray next = new JSONArray();
        for (int i = 0; i < old.length(); i++) {
            JSONObject a = old.optJSONObject(i);
            if (a != null && !a.optString("id").equals(id)) next.put(a);
        }
        prefs(c).edit().putString(KEY, next.toString()).apply();
    }

    /** بعد از روشن شدن گوشی آلارم‌ها دوباره تنظیم می‌شوند */
    static synchronized void restore(Context c) {
        JSONArray list = stored(c);
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length(); i++) {
            JSONObject a = list.optJSONObject(i);
            if (a == null) continue;
            if (a.optLong("at") > now - MISSED_WINDOW) {
                schedule(c, a);
            } else {
                remove(c, a.optString("id"));
            }
        }
    }
}
