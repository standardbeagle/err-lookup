const h = (req, res, next) => next();
const cases = {
  "app.use()": (a) => a.use(),
  "app.use(undefined)": (a) => a.use(undefined),
  "app.use(require('./empty')), a file that never sets module.exports": (a) => a.use(require('./empty')),
  "app.use({})": (a) => a.use({}),
  "app.use({ default: fn })": (a) => a.use({ default: h }),
  "app.use(require('./esm.mjs')), a file with export default": (a) => a.use(require('./esm.mjs')),
  "app.use(require('./esm.mjs').default)": (a) => a.use(require('./esm.mjs').default),
  "app.use('/api')": (a) => a.use('/api'),
  "app.use([])": (a) => a.use([]),
  "app.use('/api', undefined)": (a) => a.use('/api', undefined),
  "app.use('/api', {})": (a) => a.use('/api', {}),
  "app.use([fn, fn])": (a) => a.use([h, h]),
  "app.use('/api', fn)": (a) => a.use('/api', h),
  "app.use(express.json), brackets forgotten": (a, x) => a.use(x.json),
};
// Forgetting the brackets raises nothing, so send that app a request and wait.
async function hangs(express) {
  const app = express();
  app.use(express.json);
  app.post('/', (req, res) => res.send('ok'));
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const signal = AbortSignal.timeout(1500);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const result = await fetch(url, { method: 'POST', signal }).then((r) => `HTTP ${r.status}`, (e) => e.name === 'TimeoutError' ? 'no answer after 1.5 seconds' : `${e.name}: ${e.message}`);
  server.closeAllConnections();
  server.close();
  return result;
}

(async () => {
for (const name of ['express', 'express4']) {
  const express = require(name);
  const on = 'Express ' + require(name + '/package.json').version;
  for (const [call, run] of Object.entries(cases)) {
    let result = 'no error';
    try { run(express(), express); } catch (e) { result = `${e.name}: ${e.message}`; }
    console.log(JSON.stringify({ on, call, result }));
  }
  console.log(JSON.stringify({ on, call: 'a POST to that last app', result: await hangs(express) }));
}
})();
