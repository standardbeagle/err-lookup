import { z } from 'zod';

const Event = z.object({ createdAt: z.date() });
const schema = z.toJSONSchema(Event, {
  unrepresentable: ({ zodSchema }) => {
    if (zodSchema._zod.def.type === 'date') {
      return { type: 'string', format: 'date-time' };
    }
  },
});
console.log(schema.properties);
