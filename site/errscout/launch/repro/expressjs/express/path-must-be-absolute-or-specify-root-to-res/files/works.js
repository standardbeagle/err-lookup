const path = require('node:path');
const express = require('express');

const app = express();
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const server = app.listen(0, async () => {
  const res = await fetch(`http://localhost:${server.address().port}/`);
  console.log(res.status, (await res.text()).trim());
  server.close();
});
