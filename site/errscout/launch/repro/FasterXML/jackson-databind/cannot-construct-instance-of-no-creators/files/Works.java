import com.fasterxml.jackson.databind.ObjectMapper;

public class Works {
    static class User {
        public String name;
        User() {}
        User(String name, int age) { this.name = name; }
    }
    public static void main(String[] args) throws Exception {
        User user = new ObjectMapper().readValue("{\"name\": \"Ada\"}", User.class);
        System.out.println(user.name);
    }
}
