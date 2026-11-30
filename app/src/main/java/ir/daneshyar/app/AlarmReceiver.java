package ir.daneshyar.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String id = intent.getStringExtra("id");
        if (id == null) return;
        Notifier.show(context, id,
                intent.getStringExtra("title"),
                intent.getStringExtra("body"),
                intent.getStringExtra("channel"),
                intent.getStringExtra("screen"));
        Notifier.remove(context, id);
    }
}
