package io.github.why5xd.lifestyle;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 1x1 "Food" widget: tap to add food. Drawing lives in {@link Widgets}. */
public class FoodWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.update(ctx, m, ids, Widgets.FOOD);
    }
}
