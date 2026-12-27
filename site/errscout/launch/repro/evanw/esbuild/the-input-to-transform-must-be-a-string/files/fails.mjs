import { readFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const source = readFile('a.ts'); // a promise: no await
await esbuild.transform(source, { loader: 'ts' });
