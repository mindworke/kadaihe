import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONObject;

public final class BackupReferencesCheck {
    public static void main(String[] args) throws Exception {
        Class<?> store = Class.forName("cn.kadai.box.Store");
        Method validate = store.getDeclaredMethod("validate", JSONObject.class, boolean.class);
        Method references = store.getDeclaredMethod("references", JSONObject.class);
        validate.setAccessible(true);
        references.setAccessible(true);

        String cover = "01234567-89ab-4cde-8012-3456789abcde.jpg";
        String wishCover = "12345678-9abc-4def-8012-3456789abcde.jpg";
        String photo = "87654321-cba9-4edc-8012-3456789abcde.jpg";
        JSONObject legacy = new JSONObject("{\"version\":1,\"items\":[],\"wishes\":[],\"loans\":[{\"id\":\"old\"}]}");
        validate.invoke(null, legacy, true);
        if (!((Set<?>) references.invoke(null, legacy)).isEmpty()) throw new AssertionError("Legacy refs");

        JSONObject current = new JSONObject("{\"version\":1,\"items\":[{\"id\":\"1\",\"name\":\"A\",\"photos\":[\"" + photo +
            "\"]}],\"wishes\":[{\"id\":\"2\",\"name\":\"B\",\"cover\":\"" + wishCover +
            "\"}],\"loans\":[{\"id\":\"3\",\"cover\":\"" + cover + "\"}]}");
        validate.invoke(null, current, true);
        if (!new HashSet<>(Arrays.asList(cover, wishCover, photo)).equals(references.invoke(null, current))) {
            throw new AssertionError("Missing photo in backup references");
        }
        System.out.println("Verified support for loan covers and backward-compatible backup photo references.");
    }
}
