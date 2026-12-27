package com.visioncameraplugininatvision;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class LoggerTest {
    public static void main(String[] args) {
        formatsTheLine();
        callsEveryListenerUntilItIsRemoved();
        aListenerCanRemoveItself();
        survivesRunningOutOfMemory();
        System.out.println("LoggerTest ok");
    }

    static void formatsTheLine() {
        List<String> logs = new ArrayList<>();
        Logger.Listener listener = logs::add;
        Logger.addListener(listener);
        Logger.d("Tag", "debug");
        Logger.w("Tag", "100% of %s");
        Logger.e("Tag", "error");
        Logger.removeListener(listener);

        List<String> messages = Arrays.asList("debug", "100% of %s", "error");
        check(logs.size() == messages.size(), "one line per call");
        for (int i = 0; i < logs.size(); i++) {
            String log = logs.get(i);
            check(log.matches("\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d: .*"), "time of: " + log);
            check(log.substring(19).equals(": Tag: " + messages.get(i)), "tag and message of: " + log);
        }
    }

    static void callsEveryListenerUntilItIsRemoved() {
        List<String> first = new ArrayList<>();
        List<String> second = new ArrayList<>();
        Logger.Listener firstListener = first::add;
        Logger.Listener secondListener = second::add;
        Logger.addListener(firstListener);
        Logger.addListener(secondListener);
        Logger.d("Tag", "both");
        Logger.removeListener(firstListener);
        Logger.removeListener(firstListener);
        Logger.d("Tag", "second only");
        Logger.removeListener(secondListener);
        Logger.d("Tag", "none");

        check(first.size() == 1, "lines of the first listener");
        check(second.size() == 2, "lines of the second listener");
    }

    static void aListenerCanRemoveItself() {
        List<String> logs = new ArrayList<>();
        Logger.Listener listener = new Logger.Listener() {
            @Override
            public void onLog(String log) {
                logs.add(log);
                Logger.removeListener(this);
            }
        };
        Logger.addListener(listener);
        Logger.d("Tag", "first");
        Logger.d("Tag", "second");
        check(logs.size() == 1, "lines of a listener that removes itself");
    }

    static void survivesRunningOutOfMemory() {
        Logger.Listener listener = log -> {
            throw new OutOfMemoryError("expected by LoggerTest");
        };
        Logger.addListener(listener);
        Logger.w("Tag", "message");
        Logger.removeListener(listener);
    }

    static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
