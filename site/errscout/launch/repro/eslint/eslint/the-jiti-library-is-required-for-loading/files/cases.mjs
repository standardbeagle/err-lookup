import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const on = 'ESLint ' + JSON.parse(execFileSync('node', ['-p', 'JSON.stringify(require("./without/node_modules/eslint/package.json").version)'], { encoding: 'utf8' }));
const ts = (body) => `import { defineConfig } from 'eslint/config';\n${body}`;
const good = ts("export default defineConfig([{ rules: { 'no-var': 'error' } }]);\n");
function lint(call, from, name, config, args = [], env = {}) {
  const d = `${from}/case`;
  mkdirSync(d, { recursive: true });
  writeFileSync(`${d}/${name}`, config); writeFileSync(`${d}/index.js`, 'var a = 1;\n');
  const r = spawnSync('node', [...(env.node ?? []), '../node_modules/eslint/bin/eslint.js', ...args, 'index.js'], { cwd: d, encoding: 'utf8', env: { ...process.env, ...env.vars } });
  const out = r.stdout + r.stderr;
  const error = out.split('\n').find((l) => /^\w*Error\b.*:/.test(l));
  console.log(JSON.stringify({ on, call, result: out.includes('Unexpected var') ? 'config loaded, no-var reported' : error ?? out.trim().split('\n').slice(0, 3).join(' ') }));
  rmSync(d, { recursive: true });
}
lint('eslint.config.ts, no jiti', 'without', 'eslint.config.ts', good);
lint('eslint.config.mts, no jiti', 'without', 'eslint.config.mts', good);
lint('eslint.config.js, no jiti', 'without', 'eslint.config.js', good);
lint('eslint.config.ts, jiti 2', 'with', 'eslint.config.ts', good);
lint('eslint.config.ts, jiti 1', 'old', 'eslint.config.ts', good);
lint('no jiti, --flag unstable_native_nodejs_ts_config', 'without', 'eslint.config.ts', good, ['--flag', 'unstable_native_nodejs_ts_config']);
lint('--flag unstable_native_nodejs_ts_config, and an enum in the config', 'without', 'eslint.config.ts', ts("enum Level { Error = 'error' }\nexport default defineConfig([{ rules: { 'no-var': Level.Error } }]);\n"), ['--flag', 'unstable_native_nodejs_ts_config']);
lint('jiti 2, and an enum in the config', 'with', 'eslint.config.ts', ts("enum Level { Error = 'error' }\nexport default defineConfig([{ rules: { 'no-var': Level.Error } }]);\n"));
lint('jiti 2, and a type error in the config', 'with', 'eslint.config.ts', ts("const n: number = 'text';\nexport default defineConfig([{ rules: { 'no-var': 'error' } }]);\n"));
