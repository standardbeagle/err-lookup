import fs from 'node:fs';
import * as esbuild from 'esbuild';

const on = 'esbuild ' + esbuild.version;
const text = fs.readFileSync('a.ts', 'utf8');
const bytes = new TextEncoder().encode(text);
const cases = {
  "a promise": () => fs.promises.readFile('a.ts'),
  "undefined": () => undefined,
  "an options object, { entryPoints: ['a.ts'] }": () => ({ entryPoints: ['a.ts'] }),
  "an ArrayBuffer": () => bytes.buffer,
  "new Uint8Array(arrayBuffer)": () => new Uint8Array(bytes.buffer),
  "a Buffer": () => fs.readFileSync('a.ts'),
  "a string": () => text,
  "an empty string": () => '',
  "the file name 'a.ts'": () => 'a.ts',
  "fs.readFile('a.ts'), no callback": () => fs.readFile('a.ts'),
};
for (const [call, input] of Object.entries(cases)) {
  let result;
  try { result = 'returns ' + JSON.stringify((await esbuild.transform(input(), { loader: 'ts' })).code); }
  catch (e) { result = `${e.name}: ${e.errors ? e.errors[0].text : e.message.split('\n')[0]}`; }
  console.log(JSON.stringify({ on, call, result }));
}
