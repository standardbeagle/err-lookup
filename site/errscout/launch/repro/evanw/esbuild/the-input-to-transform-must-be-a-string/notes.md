FIX TERMS: await; Uint8Array

THE FIX IN WORDS:
transform takes source text or a Uint8Array. If you pass what readFile returns, put await in front of readFile. If you have an ArrayBuffer, wrap it in new Uint8Array().

CAUSE:
several things give this one message: a promise, undefined, an ArrayBuffer, an options object like { entryPoints: ['a.ts'] }. message doesn't say which. log what you pass
in our script it was a promise: readFile from node:fs/promises returns a promise. without await the promise is what transform gets
stack trace: only esbuild and Node frames, your line isn't in it

STORIES:
- passing the file name: transform('a.ts') gives no error. compiles the name as code, returns "a.ts;\n". transform wants the source text, not a file name
- build options, { entryPoints: ['a.ts'] }, passed to transform: this same message. those options belong to esbuild.build
- Buffer straight from readFile works, no need for 'utf8', Node's Buffer is a Uint8Array. an ArrayBuffer isn't one, same error, new Uint8Array(arrayBuffer) works
- fs.readFile, the callback one, called with no callback: Node complains first, "The "cb" argument must be of type function", esbuild never reached
- undefined gives the same message, so a variable that never got filled in looks like a missing await
