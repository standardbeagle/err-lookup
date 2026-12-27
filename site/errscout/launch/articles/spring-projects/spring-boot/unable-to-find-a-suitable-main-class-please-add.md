First check where your main class lives. With several modules, run `mvn -pl app spring-boot:run`, swapping `app` for your module's name. With one module, put the class under `src/main/java` with `public static void main(String[] args)`.

From the parent folder, Maven hits the parent first, which holds only a `pom.xml`, so there's no class to find. Look for "on project parent" in the error; if that isn't your module, this is why. Because the plugin reads compiled classes, not source files, any folder Maven skips compiling stays invisible.

The message suggests a `mainClass` property. Giving it a missing class gets past the search and dies with "Process terminated with exit code: 1". Two classes with `@SpringBootApplication` and a main trigger "Unable to find a single main class from the following candidates" and list them; a second main without the annotation is fine.
