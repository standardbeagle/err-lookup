FIX TERMS: toJSONSchema; unrepresentable; date-time

THE FIX IN WORDS:
To keep z.date(), pass z.toJSONSchema a function as unrepresentable. It returns type string and format date-time for date fields and nothing for the rest. If the value is a string in your code anyway, use z.iso.datetime() instead of z.date() and no options are needed.

CAUSE:
the two options change the JSON Schema and nothing else. z.date() itself still wants a Date: give it '2026-01-02T03:04:05Z' to parse and it says "Invalid input: expected date, received string". so JSON that fits the schema still has to be turned into a Date first
cause: JSON has no date type. zod throws rather than guess
zod calls the function for each schema it can't convert. returning nothing keeps the error, so a z.bigint() on the same object still throws
unrepresentable: 'any' gives {} for every such field, which accepts anything. an override can fill the date back in, but only together with 'any': alone, zod throws first and never calls it

STORIES:
- z.iso.datetime().pipe(z.date()) looks like it should work: same error. also can't parse '2026-01-02T03:04:05Z': "Invalid input: expected date, received string", pipe hands the string on unconverted
- want a Date in code and a string in JSON: z.codec() from ISO string to Date. throws the same error by default, with io: 'input' it gives string / date-time and a pattern, and decoding '2026-01-02T03:04:05Z' gives a Date
- z.bigint() does the same thing, message says BigInt where this one says Date
- z.coerce.date() no help, same error

- z.iso.datetime().pipe(z.coerce.date()) with io: 'input': string / date-time and a pattern, and it parses '2026-01-02T03:04:05Z' to a Date. by default it throws, like the other pipe
