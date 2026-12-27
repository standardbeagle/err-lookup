import com.fasterxml.jackson.annotation.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;

public class Cases {
    static class NoDefault { public String name; NoDefault(String name, int age) {} }
    static class OneText { public String name; OneText(String name) {} }
    static class PrivateDefault { public String name; private PrivateDefault() {} PrivateDefault(String name, int age) {} }
    static class Creator { String name; @JsonCreator Creator(@JsonProperty("name") String name) { this.name = name; } }
    record Rec(String name) {}
    class Inner { public String name; }
    static class Nested { public String name; }
    static abstract class Shape { public String name; }
    interface Named { String getName(); }
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type") @JsonSubTypes(@JsonSubTypes.Type(value = Circle.class, name = "circle")) interface Typed {}
    static class Circle implements Typed { public String name; }
    static class Holder { public List<Nested> items; }
    enum Color { RED }

    static final ObjectMapper mapper = new ObjectMapper();
    static void show(String call, String json, Class<?> type) throws Exception {
        String result;
        try {
            mapper.readValue(json, type);
            result = "reads it";
        } catch (Exception e) {
            result = e.getClass().getSimpleName() + ": " + e.getMessage().split("\n")[0];
        }
        var row = mapper.createObjectNode();
        row.put("on", "Jackson " + mapper.version()).put("call", call).put("result", result);
        System.out.println(row);
    }
    public static void main(String[] args) throws Exception {
        String ada = "{\"name\":\"Ada\"}";
        show("a class whose only constructor takes two values", ada, NoDefault.class);
        show("a class whose only constructor takes one String", ada, OneText.class);
        show("the first class with a private constructor that takes nothing", ada, PrivateDefault.class);
        show("a constructor with @JsonCreator and @JsonProperty", ada, Creator.class);
        show("a record", ada, Rec.class);
        show("an inner class that is not static", ada, Inner.class);
        show("a static nested class", ada, Nested.class);
        show("an abstract class", ada, Shape.class);
        show("an interface", ada, Named.class);
        show("an interface with @JsonTypeInfo and a type in the JSON", "{\"type\":\"circle\",\"name\":\"Ada\"}", Typed.class);
        show("the JSON is text, \"Ada\", and the class expects an object", "\"Ada\"", Nested.class);
        show("the JSON is an empty text, \"\"", "\"\"", Nested.class);
        show("the JSON is a number, 5", "5", Nested.class);
        show("a list field that gets text items", "{\"items\":[\"Ada\"]}", Holder.class);
        show("the JSON is an array", "[" + ada + "]", Nested.class);
    }
}
