import java.util.List;
import java.util.logging.LogManager;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.*;
import org.springframework.core.SpringVersion;
import org.springframework.stereotype.Component;

public class Cases {
    interface Mail {}
    static class Plain implements Mail {}
    @Component static class Smtp implements Mail {}
    @Component static class Fake implements Mail {}
    @Component @Primary static class Main implements Mail {}
    @Component @Profile("prod") static class Prod implements Mail {}
    @Configuration static class Method { @Bean Mail mail() { return new Plain(); } }
    @Configuration static class NoBean { Mail mail() { return new Plain(); } }

    @Component static class Needs { Needs(Mail mail) {} }
    @Component static class Field { @Autowired Mail mail; }
    @Component static class Optional { @Autowired(required = false) Mail mail; }
    @Component static class Provider { Provider(ObjectProvider<Mail> mail) { mail.getIfAvailable(); } }
    @Component static class All { All(List<Mail> mail) {} }
    @Component static class Named { Named(@Qualifier("smtp") Mail mail) {} }
    @Component static class ByConcrete { ByConcrete(Smtp mail) {} }

    static void show(String call, Class<?>... classes) { show(call, null, classes); }
    static void show(String call, String profile, Class<?>... classes) {
        String result = "starts";
        try (var c = new AnnotationConfigApplicationContext()) {
            if (profile != null) c.getEnvironment().setActiveProfiles(profile);
            c.register(classes);
            c.refresh();
        } catch (Exception e) {
            Throwable t = e;
            while (t.getCause() != null) t = t.getCause();
            result = t.getClass().getSimpleName() + ": " + t.getMessage();
        }
        System.out.printf("{\"on\":\"Spring %s\",\"call\":\"%s\",\"result\":\"%s\"}%n", SpringVersion.getVersion(), call.replace("\"", "\\\""), result.replace("\\", "\\\\").replace("\"", "\\\""));
    }
    public static void main(String[] args) {
        LogManager.getLogManager().reset();
        show("constructor needs Mail, nothing registered", Needs.class);
        show("@Autowired field needs Mail, nothing registered", Field.class);
        show("the implementation has @Component", Needs.class, Smtp.class);
        show("a @Bean method returns it", Needs.class, Method.class);
        show("a @Configuration method without @Bean returns it", Needs.class, NoBean.class);
        show("the implementation has @Profile(\"prod\"), no profile active", Needs.class, Prod.class);
        show("the implementation has @Profile(\"prod\"), prod active", "prod", Needs.class, Prod.class);
        show("two implementations", Needs.class, Smtp.class, Fake.class);
        show("two implementations, one with @Primary", Needs.class, Smtp.class, Main.class);
        show("two implementations, @Qualifier naming one that isn't there", Named.class, Fake.class, Main.class);
        show("@Autowired(required = false), nothing registered", Optional.class);
        show("ObjectProvider<Mail>, nothing registered", Provider.class);
        show("List<Mail>, nothing registered", All.class);
        show("List<Mail>, two implementations", All.class, Smtp.class, Fake.class);
    }
}
