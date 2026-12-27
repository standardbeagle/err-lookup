import { z } from 'zod';

const Event = z.object({ createdAt: z.date() });
z.toJSONSchema(Event);
