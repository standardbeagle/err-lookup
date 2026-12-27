Pass `z.toJSONSchema` `unrepresentable: 'any'` and an override for `z.date()`. Set `type` to `string` and `format` to `date-time` for date fields. If it's a string in code anyway, use `z.iso.datetime()` with no options.

JSON has no date type, so for `Error: Date cannot be represented in JSON Schema`, Zod throws instead of guessing. You need both options: `unrepresentable: 'any'` alone gives `{}`, accepting anything, while the override alone never runs because Zod throws first. Because `unrepresentable: 'any'` covers every field, a `z.bigint()` on the same object also loses its error and becomes `{}`—look through the schema you get.

Those options only change the JSON Schema. `z.date()` still wants a `Date`: we passed `'2026-01-02T03:04:05Z'` and got `"Invalid input: expected date, received string"`, so matching JSON still has to be turned into a `Date` first.

`z.iso.datetime().pipe(z.date())` throws the same error and fails on `'2026-01-02T03:04:05Z'` with `"Invalid input: expected date, received string"`, since `pipe` hands the string on unconverted. `z.coerce.date()` throws it too. For a `Date` in code and a string in JSON, `z.codec()` from ISO string to `Date` throws by default, gives `string` / `date-time` and a pattern with `io: 'input'`, and decodes `'2026-01-02T03:04:05Z'` to a `Date`.
