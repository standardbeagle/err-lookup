const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync('src', { recursive: true });
fs.mkdirSync('.hidden', { recursive: true });
fs.writeFileSync('.hidden/page.html', 'x');
const src = path.join(__dirname, 'src'); // stands in for __dirname of a file in src/
const cases = {
  "res.sendFile('index.html')": (r) => r.sendFile('index.html'),
  "res.sendFile('./index.html')": (r) => r.sendFile('./index.html'),
  "res.sendFile(__dirname + '/index.html')": (r) => r.sendFile(__dirname + '/index.html'),
  "res.sendFile(__dirname + 'index.html'), slash forgotten": (r) => r.sendFile(__dirname + 'index.html'),
  "res.sendFile(path.join(__dirname, 'index.html'))": (r) => r.sendFile(path.join(__dirname, 'index.html')),
  "res.sendFile(path.resolve('index.html'))": (r) => r.sendFile(path.resolve('index.html')),
  "res.sendFile('index.html', { root: __dirname })": (r) => r.sendFile('index.html', { root: __dirname }),
  "res.sendFile('index.html', { root: '.' })": (r) => r.sendFile('index.html', { root: '.' }),
  "res.sendFile('/index.html')": (r) => r.sendFile('/index.html'),
  "from src/: res.sendFile(__dirname + '/../index.html')": (r) => r.sendFile(src + '/../index.html'),
  "from src/: res.sendFile(path.join(__dirname, '../index.html'))": (r) => r.sendFile(path.join(src, '../index.html')),
  "from src/: res.sendFile('../index.html', { root: __dirname })": (r) => r.sendFile('../index.html', { root: src }),
  "a file in a folder named .hidden, absolute path": (r) => r.sendFile(path.join(__dirname, '.hidden/page.html')),
  "that file, with { dotfiles: 'allow' }": (r) => r.sendFile(path.join(__dirname, '.hidden/page.html'), { dotfiles: 'allow' }),
  "res.sendFile(undefined)": (r) => r.sendFile(undefined),
  "res.download('index.html')": (r) => r.download('index.html'),
};
(async () => {
  Object.assign(cases, (await import('./esm.mjs')).cases);
  for (const name of ['express', 'express4']) {
    const express = require(name);
    const on = 'Express ' + require(name + '/package.json').version;
    for (const [call, run] of Object.entries(cases)) {
      const app = express();
      let error = '';
      app.get('/', (req, res) => run(res));
      app.use((err, req, res, next) => { error = `${err.name}: ${err.message}`; res.status(err.status || 500).end(); });
      const server = app.listen(0);
      await new Promise((r) => server.once('listening', r));
      const res = await fetch(`http://127.0.0.1:${server.address().port}/`);
      await res.text();
      server.close();
      console.log(JSON.stringify({ on, call, result: `HTTP ${res.status}${error && ', ' + error}` }));
    }
  }
})();
