FIX TERMS: -pl app; src/main/java

THE FIX IN WORDS:
If the project has several modules, run the one with the main class: mvn -pl app spring-boot:run, with your module's name in place of app. If it has only one, check that the class is under src/main/java and has public static void main(String[] args).

CAUSE:
cause: from the parent folder, Maven runs the plugin on the parent first. the parent has only a pom.xml, so there's no class to find
the error line says which module it was looking in, "on project parent". if that's not the module with your class, it's this
the plugin looks at compiled classes, not at source files. a class in a folder Maven doesn't compile isn't there for it

STORIES:
- App.java directly in src/main, or in src/com/example: Maven doesn't compile it and doesn't say so. the first you hear of it is this message
- main(String args) without the square brackets compiles, but it isn't a main method. same message
- main without public or without static, same message on Java 21
- App.java in src/test/java isn't found either
- two classes with @SpringBootApplication and a main give another error, "Unable to find a single main class from the following candidates", and it lists them. a second main in a class without the annotation is no problem
- the message suggests a mainClass property. naming a class that isn't there gets past the search and then stops with "Process terminated with exit code: 1"
