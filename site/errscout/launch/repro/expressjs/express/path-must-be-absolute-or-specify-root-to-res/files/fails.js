const express = require('express');

const app = express();
app.get('/', (req, res) => res.sendFile('index.html'));

const server = app.listen(0, async () => {
  const res = await fetch(`http://localhost:${server.address().port}/`);
  console.log(res.status);
  server.close();
});
