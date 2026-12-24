package com.visioncameraplugininatvision;

import java.text.SimpleDateFormat;
import java.util.Date;

import timber.log.Timber;

/** Passes every log line, with its time and tag, to a listener. */
public class LogEventTree extends Timber.DebugTree {
    public interface Listener {
        void onLog(String log);
    }

    private final Listener mListener;

    public LogEventTree(Listener listener) {
        super();
        mListener = listener;
    }

    @Override
    protected void log(int priority, String tag, String message, Throwable t) {
        StringBuilder builder = new StringBuilder();

        try {
            Date now = new Date();
            SimpleDateFormat dateString = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss");

            String formattedMessage = builder
                    .append(dateString.format(now))
                    .append(": ")
                    .append(tag)
                    .append(": ")
                    .append(message)
                    .toString();

            mListener.onLog(formattedMessage);
        } catch (OutOfMemoryError e) {
            // Can't print to log in this case since the OOM exception is within the log tree itself
            e.printStackTrace();
        }
    }

    @Override
    protected String createStackElementTag(StackTraceElement element) {
        // Add log statements line number to the log
        return super.createStackElementTag(element) + " - #" + element.getLineNumber();
    }
}
