import com.fasterxml.jackson.databind.ObjectMapper;

public class Fails {
    static class User {
        public String name;
        User(String name, int age) { this.name = name; }
    }
    public static void main(String[] args) throws Exception {
        User user = new ObjectMapper().readValue("{\"name\": \"Ada\"}", User.class);
        System.out.println(user.name);
    }
}
