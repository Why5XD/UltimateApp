package io.github.why5xd.lifestyle;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** Water & supplements widget; drawing and tap logic live in {@link Widgets}. */
public class HabitsWidget extends AppWidgetProvider {
    static final String TAP = "io.github.why5xd.lifestyle.HABIT_TAP";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.update(ctx, m, ids, Widgets.HABITS);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (TAP.equals(intent.getAction())) {
            Widgets.habitTap(ctx, intent.getStringExtra("id"));
            Widgets.updateAll(ctx);
            return;
        }
        super.onReceive(ctx, intent);
    }
}
