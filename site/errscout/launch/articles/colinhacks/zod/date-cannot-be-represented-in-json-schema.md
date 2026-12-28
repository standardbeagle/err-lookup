Pass `z.toJSONSchema` a function as `unrepresentable`. Return `type` `string` and `format` `date-time` for `z.date()`, and nothing for the rest. If it's a string in code anyway, use `z.iso.datetime()` with no options.

JSON has no date type, so for `Error: Date cannot be represented in JSON Schema`, Zod throws instead of guessing. It calls your function for each schema it can't convert. When the function returns nothing, Zod still throws, so a `z.bigint()` on the same object keeps its error. The shorter `unrepresentable: 'any'` turns both fields into `{}`, which accepts anything. An `override` can fill the date back in, but only together with `'any'`: on its own, Zod throws first.

This only changes the JSON Schema. `z.date()` still wants a `Date`: we passed `'2026-01-02T03:04:05Z'` and got `"Invalid input: expected date, received string"`.

For a `Date` in code and a string in JSON, use `z.iso.datetime().pipe(z.coerce.date())` with `io: 'input'`. It gives `string` / `date-time` and a pattern, and parses `'2026-01-02T03:04:05Z'` to a `Date`. Without `io: 'input'` you get the same error, because Zod describes the `Date` that comes out. `z.iso.datetime().pipe(z.date())` throws it too, and can't parse the string either.
