import { readFileSync } from 'node:fs';
import { z } from 'zod';

const on = 'Zod ' + JSON.parse(readFileSync('node_modules/zod/package.json')).version;
const toDate = ({ zodSchema, jsonSchema }) => {
  if (zodSchema._zod.def.type === 'date') Object.assign(jsonSchema, { type: 'string', format: 'date-time' });
};
const dates = ({ zodSchema }) => (zodSchema._zod.def.type === 'date' ? { type: 'string', format: 'date-time' } : undefined);
const coerced = z.iso.datetime().pipe(z.coerce.date());
const codec = z.codec(z.iso.datetime(), z.date(), {
  decode: (s) => new Date(s),
  encode: (d) => d.toISOString(),
});
const pipe = z.iso.datetime().pipe(z.date());
// The pattern for ISO dates is 300 characters long, so say that it's there and leave it out.
const brief = ({ $schema, pattern, ...rest }) => JSON.stringify(rest) + (pattern ? ' and a regular expression as pattern' : '');
const mixed = z.object({ at: z.date(), id: z.bigint() });
const cases = {
  "z.date(), no options": () => brief(z.toJSONSchema(z.date())),
  "z.coerce.date(), no options": () => brief(z.toJSONSchema(z.coerce.date())),
  "z.date() with unrepresentable: 'any' alone": () => brief(z.toJSONSchema(z.date(), { unrepresentable: 'any' })),
  "z.date() with override alone": () => brief(z.toJSONSchema(z.date(), { override: toDate })),
  "z.iso.datetime()": () => brief(z.toJSONSchema(z.iso.datetime())),
  "z.iso.datetime().pipe(z.date())": () => brief(z.toJSONSchema(pipe)),
  "that pipe, parsing '2026-01-02T03:04:05Z'": () => String(pipe.parse('2026-01-02T03:04:05Z')),
  "a z.codec() from ISO string to Date": () => brief(z.toJSONSchema(codec)),
  "that codec with io: 'input'": () => brief(z.toJSONSchema(codec, { io: 'input' })),
  "that codec, decoding '2026-01-02T03:04:05Z'": () => 'Date ' + codec.decode('2026-01-02T03:04:05Z').toISOString(),
  "z.iso.datetime().pipe(z.coerce.date()) with io: 'input'": () => brief(z.toJSONSchema(coerced, { io: 'input' })),
  "z.iso.datetime().pipe(z.coerce.date()), no options": () => brief(z.toJSONSchema(coerced)),
  "that coerced pipe, parsing '2026-01-02T03:04:05Z'": () => 'Date ' + coerced.parse('2026-01-02T03:04:05Z').toISOString(),
  "the function, on an object that also has a z.bigint()": () => JSON.stringify(z.toJSONSchema(mixed, { unrepresentable: dates }).properties),
  "unrepresentable: 'any' and an override, on that object": () => JSON.stringify(z.toJSONSchema(mixed, { unrepresentable: 'any', override: toDate }).properties),
  "z.date() parsing '2026-01-02T03:04:05Z'": () => String(z.date().parse('2026-01-02T03:04:05Z')),
  "z.bigint(), no options": () => brief(z.toJSONSchema(z.bigint())),
};
for (const [call, run] of Object.entries(cases)) {
  let result;
  try { result = run(); } catch (e) { result = `${e.name}: ${e.issues ? e.issues[0].message : e.message}`; }
  console.log(JSON.stringify({ on, call, result }));
}
