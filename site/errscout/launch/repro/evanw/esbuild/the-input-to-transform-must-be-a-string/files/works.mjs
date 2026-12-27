import { readFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const source = await readFile('a.ts');
const { code } = await esbuild.transform(source, { loader: 'ts' });
console.log(code);
