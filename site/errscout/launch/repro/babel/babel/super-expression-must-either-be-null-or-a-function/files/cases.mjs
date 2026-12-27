import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { transformSync, version } from '@babel/core';

const require = createRequire(import.meta.url);
let n = 0;
// Each case is a folder of small CommonJS files, compiled for an old browser, and once more left as it is.
function show(call, files) {
  for (const [on, targets] of [[`Babel ${version}, for IE 11`, 'ie 11'], [`Babel ${version}, classes kept`, 'node 24']]) {
    const dir = `./case${n++}`;
    mkdirSync(dir);
    for (const [name, code] of Object.entries(files)) {
      writeFileSync(`${dir}/${name}.cjs`, transformSync(code, { configFile: false, sourceType: 'script', presets: [['@babel/preset-env', { targets }]] }).code);
    }
    let result = 'no error';
    try { require(`${dir}/main.cjs`); } catch (e) { result = `${e.name}: ${e.message}`; }
    console.log(JSON.stringify({ on, call, result }));
  }
}
show('extends undefined', { main: 'const lib = {}; class A extends lib.Missing {}' });
show('extends null', { main: 'class A extends null {}' });
show('extends an object', { main: 'const Base = {}; class A extends Base {}' });
show('extends a string', { main: "class A extends 'Base' {}" });
show('extends a class', { main: 'class Base {} class A extends Base {}' });
show('module.exports forgotten in base', { base: 'class Base {}', main: "const Base = require('./base.cjs'); class A extends Base {}" });
show('exports.Base read without braces', { base: 'exports.Base = class {};', main: "const Base = require('./base.cjs'); class A extends Base {}" });
show('exports.Base read with braces', { base: 'exports.Base = class {};', main: "const { Base } = require('./base.cjs'); class A extends Base {}" });
show('two files that require each other', { base: "require('./child.cjs'); exports.Base = class {};", child: "const { Base } = require('./base.cjs'); class Child extends Base {}", main: "require('./base.cjs');" });
show('the same two files, child loaded first', { base: "require('./child.cjs'); exports.Base = class {};", child: "const { Base } = require('./base.cjs'); class Child extends Base {}", main: "require('./child.cjs');" });
