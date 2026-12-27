When `transform` gives you `ERROR: The input to "transform" must be a string or a Uint8Array`, look at what you pass. It takes source text or a `Uint8Array`. If you pass what `readFile` returns, put `await` in front of `readFile`. If you have an `ArrayBuffer`, wrap it in `new Uint8Array()`.

In our script it was a promise: `readFile` from `node:fs/promises` returns a promise, and without `await`, the promise is what `transform` gets. Several things give this one message—a promise, `undefined`, an `ArrayBuffer`, an options object like `{ entryPoints: ['a.ts'] }`—and the message doesn't say which, so log what you pass. The stack trace is only esbuild and Node frames; your line isn't in it.

We passed build options, `{ entryPoints: ['a.ts'] }`, to `transform` and got the same message. Those options belong to `esbuild.build`.

We tried the file name: `transform('a.ts')` gives no error. It compiles the name as code and returns `"a.ts;\n"`. `transform` wants the source text, not a file name.
