FIX TERMS: @ComponentScan("com.example")

THE FIX IN WORDS:
First check that the class has @Component, @Service or @Repository, or that a @Bean method returns it. If it does, check its package: @ComponentScan without a value looks in the package of the class it is on and below. Name a package that covers both, @ComponentScan("com.example"), or move the configuration class up.

CAUSE:
cause: the configuration class is in com.example.app and Mailer is in com.example.mail, next to it and not below it. so Spring never saw Mailer, @Service or not. there is no warning about that
if the message goes on with 'expected single matching bean but found 2', you have the opposite problem: too many beans. put @Primary on one or name one with @Qualifier

STORIES:
- a method in a @Configuration class without @Bean on it: same message. the method is there, Spring just doesn't call it
- a class with @Profile("prod") and no active profile is left out, same message. with prod active it starts
- a @Qualifier with a name that isn't there also says no qualifying bean, although two beans of the type exist. the annotation is printed at the end of the message
- a List<Mail> in the constructor starts with no beans at all
- for something that may be missing, @Autowired(required = false) or an ObjectProvider starts without it
