import { createServer as http } from 'node:http';
import { createServer } from 'vite';

// Something else already has the port.
const other = http().listen(5173, '127.0.0.1');
await new Promise((r) => other.once('listening', r));

const vite = await createServer({
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
await vite.listen();
console.log(vite.resolvedUrls.local);
await vite.close();
other.close();
