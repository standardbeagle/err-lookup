import { z } from 'zod';

const Event = z.object({ createdAt: z.date() });
const schema = z.toJSONSchema(Event, {
  unrepresentable: 'any',
  override: ({ zodSchema, jsonSchema }) => {
    if (zodSchema._zod.def.type === 'date') {
      jsonSchema.type = 'string';
      jsonSchema.format = 'date-time';
    }
  },
});
console.log(schema.properties);
