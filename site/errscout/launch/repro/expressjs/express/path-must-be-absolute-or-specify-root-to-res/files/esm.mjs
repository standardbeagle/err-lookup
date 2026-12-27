// The same call from a file that uses import.
import path from 'node:path';

export const cases = {
  "in an ES module: res.sendFile(path.join(__dirname, 'index.html'))": (r) => r.sendFile(path.join(__dirname, 'index.html')),
  "in an ES module: res.sendFile(path.join(import.meta.dirname, 'index.html'))": (r) => r.sendFile(path.join(import.meta.dirname, 'index.html')),
};
