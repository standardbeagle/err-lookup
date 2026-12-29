Look at what comes after `extends`, and print it if you're not sure. In React it's `React.Component`, with a capital C. If it's a class of your own, check that its file exports it and that the braces in your import match the export. If all of that looks right, look for two files that import each other, and move the shared base class into a file of its own.

Our example has `React.component` with a small c. That doesn't exist, so the class ends up extending `undefined`. Babel checks for this in the code it writes for older browsers, and the message is Babel's own. Without that conversion, the browser or Node says `Class extends value undefined is not a constructor or null`. It's the same mistake, but that version at least tells you what the value was.

If you forget the braces and get the whole module where you wanted `exports.Base`, that's the same error again. A string after `extends` does it too.
