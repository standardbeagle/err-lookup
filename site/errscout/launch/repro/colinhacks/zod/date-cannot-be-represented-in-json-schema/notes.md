FIX TERMS: toJSONSchema; unrepresentable; override; date-time

THE FIX IN WORDS:
To keep z.date(), pass z.toJSONSchema both unrepresentable: 'any' and an override that sets type to string and format to date-time for date fields. If the value is a string in your code anyway, use z.iso.datetime() instead of z.date() and no options are needed.

CAUSE:
the two options change the JSON Schema and nothing else. z.date() itself still wants a Date: give it '2026-01-02T03:04:05Z' to parse and it says "Invalid input: expected date, received string". so JSON that fits the schema still has to be turned into a Date first
cause: JSON has no date type. zod throws rather than guess
need both options: unrepresentable: 'any' alone gives {} for the field, which accepts anything. with only the override, zod throws first and the override is never called
side effect: unrepresentable: 'any' covers every field, not just dates. an object that also has a z.bigint() loses the error for that one too, the bigint field comes out as {}, which accepts anything. look through the schema you get

STORIES:
- z.iso.datetime().pipe(z.date()) looks like it should work: same error. also can't parse '2026-01-02T03:04:05Z': "Invalid input: expected date, received string", pipe hands the string on unconverted
- want a Date in code and a string in JSON: z.codec() from ISO string to Date. throws the same error by default, with io: 'input' it gives string / date-time and a pattern, and decoding '2026-01-02T03:04:05Z' gives a Date
- z.bigint() does the same thing, message says BigInt where this one says Date
- z.coerce.date() no help, same error
