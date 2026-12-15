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

    static final int CALORIES = 0, MACROS = 1, QUICK = 2, NEXT = 3, WEIGHT = 4, WEEK = 5, HABITS = 6, FOOD = 7;
    private static final Class<?>[] PROVIDERS = {
        CaloriesWidget.class, MacrosWidget.class, QuickWidget.class, NextWorkoutWidget.class, WeightWidget.class, WeekWidget.class, HabitsWidget.class, FoodWidget.class };
    private static final String PREFS = "widgets", KEY = "snapshot";

    static synchronized void save(Context ctx, String json) {
        // the new snapshot already contains the widget taps the app has saved, so they no longer count separately
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).putString(TAKEN, "{}").commit();
    }

    private static JSONObject load(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject s;
        try { s = new JSONObject(p.getString(KEY, "{}")); } catch (Exception e) { s = new JSONObject(); }
        lang(s); // every drawing (also after a widget tap) uses the app's language
        return s;
    }

    static void updateAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (int type = 0; type < PROVIDERS.length; type++) updateType(ctx, m, type);
        scheduleMidnight(ctx);
    }

    static void updateType(Context ctx, AppWidgetManager m, int type) {
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, PROVIDERS[type]));
        if (ids.length > 0) update(ctx, m, ids, type);
    }

    /** Redraw just after midnight so yesterday's numbers (water, ticks, calories) don't stay on the home screen. */
    static void scheduleMidnight(Context ctx) {
        try {
            java.util.Calendar c = java.util.Calendar.getInstance();
            c.add(java.util.Calendar.DAY_OF_YEAR, 1);
            c.set(java.util.Calendar.HOUR_OF_DAY, 0); c.set(java.util.Calendar.MINUTE, 1); c.set(java.util.Calendar.SECOND, 0);
            Intent i = new Intent(ctx, HabitsWidget.class).setAction(HabitsWidget.REFRESH);
            PendingIntent p = PendingIntent.getBroadcast(ctx, 7001, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            android.app.AlarmManager am = (android.app.AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.set(android.app.AlarmManager.RTC, c.getTimeInMillis(), p); // not exact: no permission needed
        } catch (Exception ignored) { }
    }

    private static final int[] LAYOUTS = { R.layout.w_calories, R.layout.w_macros, R.layout.w_quick, R.layout.w_next, R.layout.w_weight, R.layout.w_week, R.layout.w_habits, R.layout.w_food };
    private static final String[] TAP_ACTION = { "food", "food", "add-food", "train", "progress", "progress", "habits", "add-food" };

    /**
     * Each widget is drawn for its own size (owner, 0.10.2): Calories left and Body weight get a compact 1x1 look,
     * Water & supplements a 2x2 look, Quick buttons stand up (1x4) unless the widget is wider than tall.
     * Sizes come from the launcher's widget options (dp); onAppWidgetOptionsChanged redraws after a resize.
     */
    static synchronized void update(Context ctx, AppWidgetManager m, int[] ids, int type) {
        JSONObject s = load(ctx);
        for (int id : ids) {
            int w = 0, hgt = 0;
            try {
                android.os.Bundle o = m.getAppWidgetOptions(id);
                w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);   // portrait width
                hgt = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0); // portrait height
            } catch (Exception ignored) { }
            boolean known = w > 0 && hgt > 0;
            RemoteViews v;
            try {
                switch (type) {
                    case CALORIES: v = calories(ctx, s, known && (w < 100 || hgt < 100)); break;
                    case MACROS: v = macros(ctx, s, known && hgt < 185); break; // 4 bars + the kcal line need about 180dp
                    case QUICK: v = quick(ctx, s, !known || hgt >= w); break;
                    case NEXT: v = next(ctx, s); break;
                    case WEIGHT: v = weight(ctx, s, known && (w < 100 || hgt < 100)); break;
                    case HABITS: v = habits(ctx, s, known, w, hgt); break;
                    case FOOD: v = food(ctx); break;
                    default: v = week(ctx, s); break;
                }
            } catch (Exception e) {
                // a drawing problem shows this widget's own empty layout (never another widget) and still opens the app
                v = new RemoteViews(ctx.getPackageName(), LAYOUTS[type]);
                v.setOnClickPendingIntent(R.id.root, open(ctx, TAP_ACTION[type]));
            }
            m.updateAppWidget(id, v);
        }
    }

    // ---------- helpers ----------
    private static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }
    /** Food numbers only count if the snapshot is from today (after midnight they reset to 0 until the app opens). */
    private static boolean fresh(JSONObject s) { return today().equals(s.optString("date")); }
    // Language (app 1.7 / page 0.17.0): the page sends its own translated widget texts in snapshot "L" {English: text}
    // and its number locale in "locale" (da-DK, fa-IR...). Missing → English, so older pages still work.
    private static JSONObject LBL = null;
    private static Locale LOC = Locale.UK;
    private static void lang(JSONObject s) {
        LBL = s == null ? null : s.optJSONObject("L");
        String tag = s == null ? "" : s.optString("locale", "");
        LOC = tag.isEmpty() ? Locale.UK : Locale.forLanguageTag(tag.replace("-u-ca-gregory-nu-arabext", "-u-nu-arabext"));
    }
    static String tr(String en) { if (LBL == null) return en; String v = LBL.optString(en, ""); return v.isEmpty() ? en : v; }
    /** tr("{n} of {goal} kcal", "n", "1,200", "goal", "2,000") */
    static String tr(String en, String... kv) { String out = tr(en); for (int i = 0; i + 1 < kv.length; i += 2) out = out.replace("{" + kv[i] + "}", kv[i + 1]); return out; }
    private static String n(double v) { return java.text.NumberFormat.getIntegerInstance(LOC).format(Math.round(v)); }
    private static String d1(double v) { java.text.NumberFormat f = java.text.NumberFormat.getNumberInstance(LOC); f.setMinimumFractionDigits(1); f.setMaximumFractionDigits(1); return f.format(v); }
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
    private static RemoteViews calories(Context ctx, JSONObject s, boolean small) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), small ? R.layout.w_calories_s : R.layout.w_calories);
        JSONObject k = s.optJSONObject("kcal");
        double goal = k == null ? 0 : k.optDouble("goal", 0), eaten = (k == null || !fresh(s)) ? 0 : k.optDouble("eaten", 0);
        if (!small) v.setTextViewText(R.id.L_title, tr("Calories left"));
        if (k == null) { v.setTextViewText(R.id.big, "–"); v.setTextViewText(R.id.small, tr("open the app")); }
        else {
            double left = goal - eaten;
            v.setTextViewText(R.id.big, n(Math.abs(left)));
            v.setTextViewText(R.id.small, left >= 0 ? (small ? tr("left") : tr("kcal left")) : (small ? tr("over") : tr("kcal over")));
        }
        v.setProgressBar(R.id.ring, 1000, per1000(eaten, goal), false);
        v.setOnClickPendingIntent(R.id.root, open(ctx, "food"));
        return v;
    }

    // ---------- 2 macros ----------
    // App 1.8 (page 0.26.0): fibre is the 4th row ("fb": [eaten, goal]). A snapshot without it (older page) hides that row.
    // On a low widget the kcal line under the bars is left out so the four bars fit.
    private static RemoteViews macros(Context ctx, JSONObject s, boolean low) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_macros);
        JSONObject mac = s.optJSONObject("macros");
        boolean f = fresh(s);
        int[][] ids = { { R.id.v_p, R.id.b_p }, { R.id.v_c, R.id.b_c }, { R.id.v_f, R.id.b_f }, { R.id.v_fb, R.id.b_fb } };
        v.setTextViewText(R.id.L_title, tr("Macros today")); v.setTextViewText(R.id.L_p, tr("Protein")); v.setTextViewText(R.id.L_c, tr("Carbs")); v.setTextViewText(R.id.L_f, tr("Fat"));
        v.setTextViewText(R.id.L_fb, tr("Fibre"));
        String[] keys = { "p", "c", "f", "fb" };
        for (int i = 0; i < keys.length; i++) {
            JSONArray a = mac == null ? null : mac.optJSONArray(keys[i]);
            if (i == 3) { v.setViewVisibility(R.id.r_fb, a == null && mac != null ? View.GONE : View.VISIBLE); if (a == null && mac != null) continue; }
            double cur = (a == null || !f) ? 0 : a.optDouble(0, 0), goal = a == null ? 0 : a.optDouble(1, 0);
            v.setTextViewText(ids[i][0], tr("{cur} / {goal} g", "cur", n(cur), "goal", n(goal)));
            v.setProgressBar(ids[i][1], 1000, per1000(cur, goal), false);
        }
        JSONObject k = s.optJSONObject("kcal");
        if (k != null) v.setTextViewText(R.id.foot, tr("{eaten} of {goal} kcal", "eaten", n(f ? k.optDouble("eaten", 0) : 0), "goal", n(k.optDouble("goal", 0))));
        else v.setTextViewText(R.id.foot, tr("Open the app once to start"));
        v.setViewVisibility(R.id.foot, low && k != null ? View.GONE : View.VISIBLE); // "open the app" always shows
        v.setOnClickPendingIntent(R.id.root, open(ctx, "food"));
        return v;
    }

    // ---------- 3 quick buttons ----------
    private static RemoteViews quick(Context ctx, JSONObject s, boolean standing) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), standing ? R.layout.w_quick_v : R.layout.w_quick);
        JSONObject nx = s.optJSONObject("next");
        v.setTextViewText(R.id.q_start_label, nx != null ? nx.optString("name", tr("Workout")) : tr("Workout"));
        v.setTextViewText(R.id.q_food_label, tr("Food")); v.setTextViewText(R.id.q_weigh_label, tr("Weigh in")); v.setTextViewText(R.id.q_relog_label, tr("Last meal"));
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
            v.setTextViewText(R.id.btn, "▶  " + tr("Start"));
            v.setOnClickPendingIntent(R.id.btn, open(ctx, "start-next"));
        } else {
            v.setTextViewText(R.id.name, tr("No routine yet"));
            v.setTextViewText(R.id.sub, tr("Make one in the app and it shows up here"));
            v.setTextViewText(R.id.btn, tr("Open Train"));
            v.setOnClickPendingIntent(R.id.btn, open(ctx, "train"));
        }
        v.setOnClickPendingIntent(R.id.root, open(ctx, "train"));
        return v;
    }

    // ---------- 5 body weight ----------
    private static RemoteViews weight(Context ctx, JSONObject s, boolean small) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), small ? R.layout.w_weight_s : R.layout.w_weight);
        JSONObject w = s.optJSONObject("weight");
        double kg = w == null ? Double.NaN : w.optDouble("kg", Double.NaN);
        if (Double.isNaN(kg)) {
            v.setTextViewText(R.id.kg, "–");
            v.setViewVisibility(R.id.change_good, View.GONE);
            v.setViewVisibility(R.id.change_flat, View.VISIBLE);
            v.setTextViewText(R.id.change_flat, small ? tr("Weigh in") : tr("Tap to weigh in"));
        } else {
            v.setTextViewText(R.id.kg, d1(kg));
            // "change" really spans the last 4 weeks; otherwise the page sends "changeLast" (since the weigh-in before)
            double ch = w.optDouble("change", Double.NaN);
            String span = " kg · " + tr("4 weeks");
            if (Double.isNaN(ch)) { ch = w.optDouble("changeLast", Double.NaN); span = " kg · " + tr("since last"); }
            boolean show = !Double.isNaN(ch) && Math.abs(ch) >= 0.05;
            String txt = show ? (ch < 0 ? "▼ " : "▲ ") + d1(Math.abs(ch)) + (small ? "" : span) : (w.optBoolean("today") ? (small ? tr("today ✓") : tr("Weighed today")) : (small ? tr("Weigh in") : tr("Tap to weigh in")));
            boolean good = show && ch < 0;
            v.setViewVisibility(R.id.change_good, good ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.change_flat, good ? View.GONE : View.VISIBLE);
            v.setTextViewText(good ? R.id.change_good : R.id.change_flat, txt);
        }
        if (!small) v.setImageViewBitmap(R.id.spark, spark(w == null ? null : w.optJSONArray("spark")));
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
        v.setTextViewText(R.id.kcal_avg, avg > 0 ? tr("Calories · avg {n}", "n", n(avg)) : tr("Calories / day"));
        v.setTextViewText(R.id.L_title, tr("Last 7 days")); v.setTextViewText(R.id.L_training, tr("Training"));
        v.setImageViewBitmap(R.id.bars, bars(kcal, goal));
        int count = wk == null ? 0 : wk.optInt("workouts", 0);
        v.setTextViewText(R.id.workouts, count == 1 ? tr("{n} workout", "n", n(count)) : tr("{n} workouts", "n", n(count)));
        double vol = wk == null ? 0 : wk.optDouble("volume", 0);
        v.setTextViewText(R.id.volume, vol > 0 ? tr("{kg} kg lifted", "kg", n(vol)) : "");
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

    // ---------- 7 water & supplements ----------
    // Taps are saved here first ({date:{id:change}} in prefs "taps") so the widget works without opening the app.
    // The app reads them (peekHabitTaps), saves each one in its own data and confirms it (ackHabitTaps): only then is it
    // moved from "taps" to "taken", which still counts on the widget until the app's next snapshot includes it.
    private static final String TAPS = "taps", TAKEN = "taken";
    // App 1.8 (page 0.26.0): tea and coffee too, always in this order. Each item the page sends (switched on in the app) gets a tile.
    private static final String[] HABIT_IDS = { "water", "creatine", "vitamins", "tea", "coffee" };
    /** Water, and tea / coffee in "count cups" mode: +1 on every tap, past the goal. Everything else is ticked off. */
    private static boolean counts(JSONObject h) { return "water".equals(h.optString("id")) || "count".equals(h.optString("mode")); }

    private static JSONObject pref(Context ctx, String key) {
        try { return new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(key, "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static synchronized String peekTaps(Context ctx) { return pref(ctx, TAPS).toString(); }

    private static void addTo(JSONObject o, String date, String id, int d) throws Exception {
        JSONObject day = o.optJSONObject(date);
        if (day == null) { day = new JSONObject(); o.put(date, day); }
        int v = day.optInt(id, 0) + d;
        if (v == 0) day.remove(id); else day.put(id, v);
        if (day.length() == 0) o.remove(date);
    }

    /** The app has saved this change: stop holding it as a tap. */
    static synchronized void ackTap(Context ctx, String date, String id, int d) {
        try {
            JSONObject t = pref(ctx, TAPS), k = pref(ctx, TAKEN);
            addTo(t, date, id, -d);
            addTo(k, date, id, d);
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TAPS, t.toString()).putString(TAKEN, k.toString()).commit();
        } catch (Exception ignored) { }
    }

    /** App 1.2 behaviour (kept for safety): hand over all taps at once. */
    static synchronized String takeTaps(Context ctx) {
        JSONObject t = pref(ctx, TAPS), k = pref(ctx, TAKEN);
        try {
            java.util.Iterator<String> ds = t.keys();
            while (ds.hasNext()) { String d = ds.next(); JSONObject day = t.optJSONObject(d); if (day == null) continue;
                java.util.Iterator<String> is = day.keys(); while (is.hasNext()) { String id = is.next(); addTo(k, d, id, day.optInt(id, 0)); } }
        } catch (Exception ignored) { }
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TAPS, "{}").putString(TAKEN, k.toString()).commit();
        return t.toString();
    }

    /** Today's count as the widget should show it: last snapshot (if from today) + taps not yet in a snapshot. */
    private static int habitCount(Context ctx, JSONObject s, JSONObject h) {
        int n = fresh(s) ? h.optInt("n", 0) : 0;
        String id = h.optString("id");
        for (String key : new String[] { TAPS, TAKEN }) {
            JSONObject day = pref(ctx, key).optJSONObject(today());
            if (day != null) n += day.optInt(id, 0);
        }
        return Math.max(0, Math.min(99, n));
    }

    private static JSONObject habit(JSONObject s, String id) {
        JSONArray a = s.optJSONArray("habits");
        if (a == null) return null;
        for (int i = 0; i < a.length(); i++) { JSONObject h = a.optJSONObject(i); if (h != null && id.equals(h.optString("id"))) return h; }
        return null;
    }

    /** Water and counted cups (tea / coffee): one more. Creatine, vitamins and ticked-off tea / coffee: one more until
     *  the goal, a tap when done takes them back to 0 (a once-a-day tick: on / off, as in the app). */
    static synchronized void habitTap(Context ctx, String id) {
        if (id == null) return;
        JSONObject s = load(ctx), h = habit(s, id);
        if (h == null) return;
        int n = habitCount(ctx, s, h), goal = Math.max(1, h.optInt("goal", 1));
        int delta = counts(h) ? (n < 99 ? 1 : 0) : (n < goal ? 1 : -n);
        if (delta == 0) return;
        try {
            JSONObject t = pref(ctx, TAPS);
            addTo(t, today(), id, delta);
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TAPS, t.toString()).commit();
        } catch (Exception ignored) { }
    }

    private static PendingIntent tap(Context ctx, String id) {
        Intent i = new Intent(ctx, HabitsWidget.class).setAction(HabitsWidget.TAP).putExtra("id", id)
            .setData(Uri.parse("lifestyle://habit/" + id)); // makes each button's intent unique
        return PendingIntent.getBroadcast(ctx, ("habit" + id).hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static final int[] SLOT = { R.id.s0, R.id.s1, R.id.s2, R.id.s3, R.id.s4, R.id.s5, R.id.s6, R.id.s7 },
        SLOT_IMG = { R.id.i0, R.id.i1, R.id.i2, R.id.i3, R.id.i4, R.id.i5, R.id.i6, R.id.i7 },
        SLOT_TXT = { R.id.t0, R.id.t1, R.id.t2, R.id.t3, R.id.t4, R.id.t5, R.id.t6, R.id.t7 };
    private static final int ROW1 = 5; // slots s0-s4 are the first row, s5-s7 the second

    private static int pic(String id, boolean on) {
        if ("creatine".equals(id)) return on ? R.drawable.h_creatine_on : R.drawable.h_creatine_off;
        if ("vitamins".equals(id)) return on ? R.drawable.h_vitamins_on : R.drawable.h_vitamins_off;
        if ("tea".equals(id)) return on ? R.drawable.h_tea_on : R.drawable.h_tea_off;
        return on ? R.drawable.h_coffee_on : R.drawable.h_coffee_off;
    }

    /**
     * Up to 5 tiles (water, creatine, vitamins, tea, coffee: the ones switched on, always in that order).
     * 1-3 tiles: one row. 4 tiles: 2 + 2. 5 tiles: 3 + 2. A narrow (2x2) widget has 2 tiles a row and shows at most 4:
     * with all 5 on, coffee (the last) shows when the widget is made wider. A very low widget puts them all in one row.
     * A short second row keeps the tiles the same width as the first (invisible spacer) so the grid stays even.
     */
    private static RemoteViews habits(Context ctx, JSONObject s, boolean known, int w, int hgt) {
        java.util.List<JSONObject> on = new java.util.ArrayList<JSONObject>();
        for (String id : HABIT_IDS) { JSONObject h = habit(s, id); if (h != null) on.add(h); }
        boolean narrow = known && w < 170, low = known && hgt < 120; // two rows of small tiles need about 120dp
        int cap = narrow ? (low ? 3 : 4) : 5;
        while (on.size() > cap) on.remove(on.size() - 1);
        int k = on.size();
        int row1 = low || k <= (narrow ? 2 : 3) ? k : narrow ? 2 : (k + 1) / 2, row2 = k - row1;
        boolean small = known && (w < 170 || hgt < 100 || (row2 > 0 && hgt < 180)); // two rows on a low widget: smaller pictures
        RemoteViews v = new RemoteViews(ctx.getPackageName(), small ? R.layout.w_habits_s : R.layout.w_habits);
        int done = 0;
        for (int j = 0; j < SLOT.length; j++) {
            int idx, vis;
            if (j < ROW1) { idx = j < row1 ? j : -1; vis = idx >= 0 ? View.VISIBLE : View.GONE; }
            else { int c = j - ROW1; idx = c < row2 ? row1 + c : -1; vis = idx >= 0 ? View.VISIBLE : (row2 > 0 && c < row1 ? View.INVISIBLE : View.GONE); }
            v.setViewVisibility(SLOT[j], vis);
            if (idx < 0) continue;
            JSONObject h = on.get(idx);
            String id = h.optString("id");
            int n = habitCount(ctx, s, h), goal = Math.max(1, h.optInt("goal", 1));
            boolean ok = n >= goal;
            if (ok) done++;
            int img;
            String label;
            if ("water".equals(id)) {
                int lvl = (int) Math.round(Math.min(1.0, n / (double) goal) * 8);
                if (n > 0 && lvl == 0) lvl = 1; // any water shows a little in the glass
                int[] glass = { R.drawable.h_glass_0, R.drawable.h_glass_1, R.drawable.h_glass_2, R.drawable.h_glass_3, R.drawable.h_glass_4,
                    R.drawable.h_glass_5, R.drawable.h_glass_6, R.drawable.h_glass_7, R.drawable.h_glass_8 };
                img = glass[lvl];
                label = n(n) + " / " + n(goal);
            } else if (counts(h)) {
                // cups of tea / coffee, as in the app: grey until the first cup, counted past the goal, never a tick
                img = pic(id, n > 0);
                label = n(n) + " / " + n(goal);
            } else {
                img = pic(id, ok);
                // the picture says which one it is; the label is short so it is never cut off on small widgets
                label = ok ? "✓ " + tr("Done") : (goal > 1 ? n(n) + " / " + n(goal) : tr("Tap"));
            }
            v.setImageViewResource(SLOT_IMG[j], img);
            v.setContentDescription(SLOT_IMG[j], h.optString("name", id));
            v.setTextViewText(SLOT_TXT[j], label);
            v.setOnClickPendingIntent(SLOT[j], tap(ctx, id));
        }
        v.setViewVisibility(R.id.r2, row2 > 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.slots, k > 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.empty, k > 0 ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.title, k > 0 && done == k ? tr("All done today ✨") : tr("Water & supplements"));
        v.setTextViewText(R.id.empty, small ? tr("Tap to set up water & supplements") : tr("Switch on water, creatine, vitamins, tea or coffee in the app (Settings → Water & supplements)"));
        v.setOnClickPendingIntent(R.id.root, open(ctx, "habits")); // title and empty space open the app
        return v;
    }

    // ---------- 8 food (1x1) ----------
    private static RemoteViews food(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.w_food);
        v.setTextViewText(R.id.L_title, tr("Food"));
        v.setOnClickPendingIntent(R.id.root, open(ctx, "add-food")); // straight to the food search
        return v;
    }
}
