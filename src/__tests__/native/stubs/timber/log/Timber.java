package timber.log;

/** Stands in for Timber when the taxonomy is compiled outside of the app. Logs nothing. */
public class Timber {
    private static final Tree TREE = new Tree();

    public static Tree tag(String tag) {
        return TREE;
    }

    public static class Tree {
        public void d(String message, Object... args) {
        }

        public void w(String message, Object... args) {
        }

        public void e(String message, Object... args) {
        }
    }
}
