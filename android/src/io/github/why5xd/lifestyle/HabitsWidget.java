package io.github.why5xd.lifestyle;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.content.Intent;

/** Water & supplements widget; drawing and tap logic live in {@link Widgets}. */
public class HabitsWidget extends AppWidgetProvider {
    static final String TAP = "io.github.why5xd.lifestyle.HABIT_TAP", REFRESH = "io.github.why5xd.lifestyle.MIDNIGHT";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.update(ctx, m, ids, Widgets.HABITS);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (TAP.equals(intent.getAction())) {
            Widgets.habitTap(ctx, intent.getStringExtra("id"));
            Widgets.updateType(ctx, AppWidgetManager.getInstance(ctx), Widgets.HABITS); // only this widget: quicker
            return;
        }
        if (REFRESH.equals(intent.getAction())) { Widgets.updateAll(ctx); return; } // just after midnight
        super.onReceive(ctx, intent);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager m, int id, Bundle options) {
        Widgets.update(ctx, m, new int[] { id }, Widgets.HABITS); // resized: pick the layout for the new size
    }
}
