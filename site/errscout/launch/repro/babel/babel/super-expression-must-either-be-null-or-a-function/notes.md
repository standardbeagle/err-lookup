FIX TERMS: React.Component; import

THE FIX IN WORDS:
Look at what comes after extends and print it. For React, it is React.Component with a capital C. For a class of your own, check that its file exports it and that braces in the import match the export. If that is right, look for two files that import each other.

CAUSE:
cause: React.component doesn't exist, so the class extends undefined. Babel checks for that in the code it writes for older browsers, and these are the words of that check
without that conversion the browser or Node says it differently: Class extends value undefined is not a constructor or null. same mistake, and that one names the value

STORIES:
- two files that require each other: the parent class isn't there yet when the child file runs. loading the child first worked in our run, so the error can come and go with the import order
- module.exports forgotten: require gives an empty object, same error
- exports.Base read without braces hands you the whole module, same error
- extends null raises nothing
- a string after extends fails too
