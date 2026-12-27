ESLint can't read your `eslint.config.ts` file without a separate loader package that it doesn't install on its own. Run `npm install --save-dev jiti` in the project to sort it out. If you'd rather not bring in another package, you can name the file `eslint.config.js` and take the types out instead.

Node loads JavaScript, so ESLint hands TypeScript config files over to `jiti`, a loader that turns TypeScript into JavaScript on the fly. `eslint.config.mts` needs it too.

`jiti` doesn't check types. We put `const n: number = 'text'` right in the config and it went straight through without a word, so `tsc` still has to find that one.

We also tried `eslint --flag unstable_native_nodejs_ts_config`, where Node reads the file instead of `jiti`. An enum in the config fails there with "TypeScript enum is not supported in strip-only mode", whereas `jiti` runs that exact same file.

And `jiti` 1 won't do the job. ESLint finds it and stops with "You are using an outdated version of the 'jiti' library". ESLint wants 2.2 or newer.
