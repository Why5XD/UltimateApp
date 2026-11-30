package io.github.why5xd.lifestyle;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Draws all LifeStyle home-screen widgets from the latest "snapshot" the web app sent (see js/native.js).
 * Colours come from res/values(-night)/colors.xml so the launcher switches them with the phone's dark mode.
 * Charts are drawn as white shapes on transparent bitmaps and tinted in the layout (android:tint).
 */
final class Widgets {
    private Widgets() { }

    static final int CALORIES = 0, MACROS = 1, QUICK = 2, NEXT = 3, WEIGHT = 4, WEEK = 5;
    private static final Class<?>[] PROVIDERS = {
        CaloriesWidget.class, MacrosWidget.class, QuickWidget.class, NextWorkoutWidget.class, WeightWidget.class, WeekWidget.class };
    private static final String PREFS = "widgets", KEY = "snapshot";

    static void save(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply();
    }

    private static JSONObject load(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try { return new JSONObject(p.getString(KEY, "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static void updateAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (int type = 0; type < PROVIDERS.length; type++) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, PROVIDERS[type]));
            if (ids.length > 0) update(ctx, m, ids, type);
        }
    }

    static void update(Context ctx, AppWidgetManager m, int[] ids, int type) {
        JSONObject s = load(ctx);
        RemoteViews v;
        try {
            switch (type) {
                case CALORIES: v = calories(ctx, s); break;
                case MACROS: v = macros(ctx, s); break;
                case QUICK: v = quick(ctx, s); break;
                case NEXT: v = next(ctx, s); break;
                case WEIGHT: v = weight(ctx, s); break;
                default: v = week(ctx, s); break;
            }
        } catch (Exception e) {
            v = new RemoteViews(ctx.getPackageName(), R.layout.w_calories);
        }
        for (int id : ids) m.updateAppWidget(id, v);
    }

    // ---------- helpers ----------
    private static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }
    /** Food numbers only count if the snapshot is from today (after midnight they reset to 0 until the app opens). */
    private static boolean fresh(JSONObject s) { return today().equals(s.optString("date")); }
    private static String n(double v) { return String.format(Locale.UK, "%,d", Math.round(v)); }
    private static int per1000(double cur, double goal) { return goal <= 0 ? 0 : (int) Math.round(Math.max(0, Math.min(1, cur / goal)) * 1000); }

    private static PendingIntent open(Context ctx, String action) {
        Intent i = new Intent(ctx, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("lifestyle://action/" + action)) // makes each button's intent unique
            .putExtra("action", action)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(ctx, action.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---------- 1 calories left ----------
    private static RemoteViews calories(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_calories);
        JSONObject k = s.optJSONObject("kcal");
        double goal = k == null ? 0 : k.optDouble("goal", 0), eaten = (k == null || !fresh(s)) ? 0 : k.optDouble("eaten", 0);
        if (k == null) { v.setTextViewText(R.id.big, "–"); v.setTextViewText(R.id.small, "open the app"); }
        else {
            double left = goal - eaten;
            v.setTextViewText(R.id.big, n(Math.abs(left)));
            v.setTextViewText(R.id.small, left >= 0 ? "kcal left" : "kcal over");
        }
        v.setProgressBar(R.id.ring, 1000, per1000(eaten, goal), false);
        v.setOnClickPendingIntent(R.id.root, open(ctx, "food"));
        return v;
    }

    // ---------- 2 macros ----------
    private static RemoteViews macros(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_macros);
        JSONObject mac = s.optJSONObject("macros");
        boolean f = fresh(s);
        int[][] ids = { { R.id.v_p, R.id.b_p }, { R.id.v_c, R.id.b_c }, { R.id.v_f, R.id.b_f } };
        String[] keys = { "p", "c", "f" };
        for (int i = 0; i < 3; i++) {
            JSONArray a = mac == null ? null : mac.optJSONArray(keys[i]);
            double cur = (a == null || !f) ? 0 : a.optDouble(0, 0), goal = a == null ? 0 : a.optDouble(1, 0);
            v.setTextViewText(ids[i][0], n(cur) + " / " + n(goal) + " g");
            v.setProgressBar(ids[i][1], 1000, per1000(cur, goal), false);
        }
        JSONObject k = s.optJSONObject("kcal");
        if (k != null) v.setTextViewText(R.id.foot, n(f ? k.optDouble("eaten", 0) : 0) + " of " + n(k.optDouble("goal", 0)) + " kcal");
        else v.setTextViewText(R.id.foot, "Open the app once to start");
        v.setOnClickPendingIntent(R.id.root, open(ctx, "food"));
        return v;
    }

    // ---------- 3 quick buttons ----------
    private static RemoteViews quick(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_quick);
        JSONObject nx = s.optJSONObject("next");
        v.setTextViewText(R.id.q_start_label, nx != null ? nx.optString("name", "Workout") : "Workout");
        v.setOnClickPendingIntent(R.id.q_food, open(ctx, "add-food"));
        v.setOnClickPendingIntent(R.id.q_weigh, open(ctx, "weigh"));
        v.setOnClickPendingIntent(R.id.q_start, open(ctx, nx != null ? "start-next" : "train"));
        v.setOnClickPendingIntent(R.id.q_relog, open(ctx, "relog"));
        return v;
    }

    // ---------- 4 next workout ----------
    private static RemoteViews next(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_next);
        JSONObject nx = s.optJSONObject("next");
        if (nx != null) {
            v.setTextViewText(R.id.name, nx.optString("name"));
            v.setTextViewText(R.id.sub, nx.optString("sub"));
            v.setTextViewText(R.id.btn, "▶  Start");
            v.setOnClickPendingIntent(R.id.btn, open(ctx, "start-next"));
        } else {
            v.setTextViewText(R.id.name, "No routine yet");
            v.setTextViewText(R.id.sub, "Make one in the app and it shows up here");
            v.setTextViewText(R.id.btn, "Open Train");
            v.setOnClickPendingIntent(R.id.btn, open(ctx, "train"));
        }
        v.setOnClickPendingIntent(R.id.root, open(ctx, "train"));
        return v;
    }

    // ---------- 5 body weight ----------
    private static RemoteViews weight(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_weight);
        JSONObject w = s.optJSONObject("weight");
        double kg = w == null ? Double.NaN : w.optDouble("kg", Double.NaN);
        if (Double.isNaN(kg)) {
            v.setTextViewText(R.id.kg, "–");
            v.setViewVisibility(R.id.change_good, View.GONE);
            v.setViewVisibility(R.id.change_flat, View.VISIBLE);
            v.setTextViewText(R.id.change_flat, "Tap to weigh in");
        } else {
            v.setTextViewText(R.id.kg, String.format(Locale.UK, "%.1f", kg));
            double ch = w.optDouble("change", Double.NaN);
            boolean show = !Double.isNaN(ch) && Math.abs(ch) >= 0.05;
            String txt = show ? (ch < 0 ? "▼ " : "▲ ") + String.format(Locale.UK, "%.1f", Math.abs(ch)) + " kg · 4 weeks" : (w.optBoolean("today") ? "Weighed today" : "Tap to weigh in");
            boolean good = show && ch < 0;
            v.setViewVisibility(R.id.change_good, good ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.change_flat, good ? View.GONE : View.VISIBLE);
            v.setTextViewText(good ? R.id.change_good : R.id.change_flat, txt);
        }
        v.setImageViewBitmap(R.id.spark, spark(w == null ? null : w.optJSONArray("spark")));
        v.setOnClickPendingIntent(R.id.root, open(ctx, "weigh"));
        return v;
    }

    // ---------- 6 last 7 days ----------
    private static RemoteViews week(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_week);
        JSONObject wk = s.optJSONObject("week");
        JSONArray days = wk == null ? null : wk.optJSONArray("days");
        double[] kcal = new double[7];
        boolean[] trained = new boolean[7];
        int[] letters = { R.id.d0, R.id.d1, R.id.d2, R.id.d3, R.id.d4, R.id.d5, R.id.d6 };
        for (int i = 0; i < 7; i++) {
            JSONObject d = days == null ? null : days.optJSONObject(i);
            kcal[i] = d == null ? 0 : d.optDouble("kcal", 0);
            trained[i] = d != null && d.optBoolean("trained");
            v.setTextViewText(letters[i], d == null ? "" : d.optString("letter"));
        }
        double goal = wk == null ? 0 : wk.optDouble("goal", 0);
        int avg = wk == null ? 0 : wk.optInt("avg", 0);
        v.setTextViewText(R.id.kcal_avg, avg > 0 ? "Calories · avg " + n(avg) : "Calories / day");
        v.setImageViewBitmap(R.id.bars, bars(kcal, goal));
        int count = wk == null ? 0 : wk.optInt("workouts", 0);
        v.setTextViewText(R.id.workouts, count + (count == 1 ? " workout" : " workouts"));
        double vol = wk == null ? 0 : wk.optDouble("volume", 0);
        v.setTextViewText(R.id.volume, vol > 0 ? n(vol) + " kg lifted" : "");
        v.setImageViewBitmap(R.id.sq_all, squares(null));
        v.setImageViewBitmap(R.id.sq_done, squares(trained));
        v.setOnClickPendingIntent(R.id.root, open(ctx, "progress"));
        return v;
    }

    // ---------- bitmaps (white shapes; tinted by the layout) ----------
    private static Paint paint() { Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(0xFFFFFFFF); return p; }

    private static Bitmap spark(JSONArray vals) {
        Bitmap b = Bitmap.createBitmap(400, 120, Bitmap.Config.ARGB_8888);
        if (vals == null || vals.length() < 2) return b;
        double lo = Double.MAX_VALUE, hi = -Double.MAX_VALUE;
        for (int i = 0; i < vals.length(); i++) { double x = vals.optDouble(i); lo = Math.min(lo, x); hi = Math.max(hi, x); }
        if (hi - lo < 0.1) { hi += 0.5; lo -= 0.5; }
        Path path = new Path();
        float lx = 0, ly = 0;
        for (int i = 0; i < vals.length(); i++) {
            float x = 8 + i * (384f / (vals.length() - 1));
            float y = (float) (12 + (1 - (vals.optDouble(i) - lo) / (hi - lo)) * 96);
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
            lx = x; ly = y;
        }
        Canvas c = new Canvas(b);
        Paint p = paint();
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(7); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND);
        c.drawPath(path, p);
        p.setStyle(Paint.Style.FILL);
        c.drawCircle(lx, ly, 9, p);
        return b;
    }

    private static Bitmap bars(double[] kcal, double goal) {
        Bitmap b = Bitmap.createBitmap(700, 200, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = paint();
        double hi = Math.max(goal * 1.1, 1);
        for (double k : kcal) hi = Math.max(hi, k);
        float w = 700f / 7, gap = 14;
        for (int i = 0; i < 7; i++) {
            if (kcal[i] <= 0) continue;
            float h = (float) Math.max(10, kcal[i] / hi * 196);
            p.setAlpha(i == 6 ? 120 : 255); // today is still in progress
            c.drawRoundRect(new RectF(i * w + gap / 2, 200 - h, (i + 1) * w - gap / 2, 200), 10, 10, p);
        }
        if (goal > 0) { // dashed goal line
            p.setAlpha(110);
            float y = (float) (200 - goal / hi * 196);
            for (float x = 0; x < 700; x += 26) c.drawRect(x, y - 2, x + 14, y + 2, p);
        }
        return b;
    }

    private static Bitmap squares(boolean[] done) {
        Bitmap b = Bitmap.createBitmap(700, 100, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = paint();
        float w = 700f / 7, gap = 14;
        for (int i = 0; i < 7; i++) {
            if (done != null && !done[i]) continue;
            c.drawRoundRect(new RectF(i * w + gap / 2, 0, (i + 1) * w - gap / 2, 100), 18, 18, p);
        }
        return b;
    }
}
