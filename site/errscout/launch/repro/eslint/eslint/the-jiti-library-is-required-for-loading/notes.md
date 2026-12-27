FIX TERMS: npm install --save-dev jiti

THE FIX IN WORDS:
Run npm install --save-dev jiti in the project. ESLint needs it to read eslint.config.ts and doesn't install it for you. If you'd rather not add a package, name the file eslint.config.js and take the types out.

CAUSE:
cause: Node loads JavaScript and ESLint hands TypeScript config files to jiti, a loader that turns TypeScript into JavaScript on the fly. eslint.config.mts needs it too

STORIES:
- jiti 1 doesn't do. ESLint finds it and stops with "You are using an outdated version of the 'jiti' library". it wants 2.2 or newer
- there is a way without jiti: eslint --flag unstable_native_nodejs_ts_config lets Node read the file. it worked with a plain config on Node 24
- with eslint --flag unstable_native_nodejs_ts_config, where Node reads the file and not jiti, an enum in the config fails, "TypeScript enum is not supported in strip-only mode". jiti runs the same file
- jiti doesn't check types. const n: number = 'text' in the config went through without a word, so tsc has to find that one
- eslint.config.js with the same rules needs no extra package
