package io.github.why5xd.lifestyle;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** Home-screen widget; drawing lives in {@link Widgets}. */
public class QuickWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.update(ctx, m, ids, Widgets.QUICK);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager m, int id, Bundle options) {
        Widgets.update(ctx, m, new int[] { id }, Widgets.QUICK); // resized: pick the layout for the new size
    }
}
