First check that the class has `@Component`, `@Service`, or `@Repository`, or that a `@Bean` method returns it. If it does, check its package: `@ComponentScan` without a value walks the package of the class it is on and below. Name a package covering both, `@ComponentScan("com.example")`, or move the configuration class up.

Here the configuration class lives in `com.example.app` and `Mailer` sits in `com.example.mail`, next to it, not below it. Spring never saw `Mailer`, `@Service` or not, and gives no warning about that. If the message goes on with `'expected single matching bean but found 2'`, you have too many beans instead. Put `@Primary` on one or name one with `@Qualifier`.

For something that may be missing, `@Autowired(required = false)` or an `ObjectProvider` starts without it. A `@Qualifier` with a name that isn't there also says no qualifying bean, although two beans of the type exist, with the annotation printed at the end of the message.
