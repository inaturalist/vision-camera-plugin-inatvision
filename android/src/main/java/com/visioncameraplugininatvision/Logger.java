package com.visioncameraplugininatvision;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Passes every log line of the library, with its time and tag, to the listeners. Logs nothing
 * without a listener.
 *
 * <p>Has no Android imports, because the tests compile it outside of the app.
 */
public final class Logger {
    public interface Listener {
        void onLog(String log);
    }

    // Lines are logged on several threads while listeners come and go
    private static final List<Listener> sListeners = new CopyOnWriteArrayList<>();

    private Logger() {
    }

    public static void addListener(Listener listener) {
        sListeners.add(listener);
    }

    /** Does nothing when the listener has been removed already. */
    public static void removeListener(Listener listener) {
        sListeners.remove(listener);
    }

    public static void d(String tag, String message) {
        log(tag, message);
    }

    public static void w(String tag, String message) {
        log(tag, message);
    }

    public static void e(String tag, String message) {
        log(tag, message);
    }

    private static void log(String tag, String message) {
        if (sListeners.isEmpty()) {
            return;
        }
        try {
            // Not shared, SimpleDateFormat is not thread-safe
            SimpleDateFormat dateFormat = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault());
            String line = dateFormat.format(new Date()) + ": " + tag + ": " + message;
            for (Listener listener : sListeners) {
                listener.onLog(line);
            }
        } catch (OutOfMemoryError e) {
            // Running out of memory is logged too, and logging it must not throw again
            e.printStackTrace();
        }
    }
}
