import { createServer as http } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createLogger, createServer, preview } from 'vite';

const on = 'Vite ' + JSON.parse(readFileSync('node_modules/vite/package.json')).version;
const busy = (port, host) => new Promise((ok) => { const s = http().listen(port, host, () => ok(s)); });
const show = (call, result) => console.log(JSON.stringify({ on, call, result }));
const quiet = () => { const said = [], l = createLogger('info'); for (const k of ['info', 'warn', 'error']) l[k] = (m) => said.push(m.replace(/\x1b\[[0-9;]*m/g, '')); return { l, said }; };

async function dev(call, server, taken) {
  const others = [];
  for (const [p, h] of taken) others.push(await busy(p, h));
  const { l, said } = quiet();
  let v;
  try {
    v = await createServer({ configFile: false, customLogger: l, server });
    await v.listen();
    const got = +new URL(v.resolvedUrls.local[0]).port;
    show(call, 'listens on ' + (server.port === 0 ? 'a free port' : got) + (said.length ? `, says "${said.join(' ').trim()}"` : ''));
  } catch (e) { show(call, `${e.name}: ${e.message}`); }
  await v?.close();
  for (const o of others) o.close();
}
const lo = '127.0.0.1';
await dev('strictPort: true, port free', { host: lo, port: 5173, strictPort: true }, []);
await dev('strictPort: true, port taken', { host: lo, port: 5173, strictPort: true }, [[5173, lo]]);
await dev('no strictPort, port taken', { host: lo, port: 5173 }, [[5173, lo]]);
await dev('no strictPort, 5173 and 5174 taken', { host: lo, port: 5173 }, [[5173, lo], [5174, lo]]);
await dev('strictPort: true, taken on 0.0.0.0 by the other program', { host: lo, port: 5173, strictPort: true }, [[5173, '0.0.0.0']]);
await dev('strictPort: true, port: 0', { host: lo, port: 0, strictPort: true }, [[5173, lo]]);

mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', '<p>hi</p>');
{
  const other = await busy(4173, lo);
  try { const p = await preview({ configFile: false, logLevel: 'silent', preview: { host: lo, port: 4173, strictPort: true } }); show('vite preview with strictPort, 4173 taken', 'listens'); await p.close(); }
  catch (e) { show('vite preview with strictPort, 4173 taken', `${e.name}: ${e.message}`); }
  other.close();
}
{
  // Two servers in middleware mode both want the default port for hot reload.
  const a = await createServer({ configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true } });
  await new Promise((r) => setTimeout(r, 300));
  const { l, said } = quiet();
  const b = await createServer({ configFile: false, customLogger: l, appType: 'custom', server: { middlewareMode: true } });
  await new Promise((r) => setTimeout(r, 300));
  show('two servers in middlewareMode', said.length ? 'starts, logs "' + said.join(' ').split('\n')[0].trim() + '"' : 'starts, logs nothing');
  await a.close(); await b.close();
}
process.exit(0);
