Look at what comes after `extends` and print it. In React, you want `React.Component` with a capital C. For your own class, check that its file exports it and that the braces in the import match the export. If that all checks out, look for two files that import each other, and move the shared base class into a file of its own.

`React.component` does not exist, so the class ends up extending `undefined`. Babel checks for that in the code it writes for older browsers, and `TypeError: Super expression must either be null or a function` are the words of that check. Without that conversion, the browser or Node says `Class extends value undefined is not a constructor or null` instead. Same mistake, and that one actually names the value.

Reading `exports.Base` without braces hands you the whole module and triggers the same error. Putting a string after `extends` fails too.
