FIX TERMS: function; module.exports; .default

THE FIX IN WORDS:
app.use() needs a function. If the file exports an object with the function in it, pass the property, like app.use(auth.requireUser). If the file never sets module.exports, require gives an empty object, so add module.exports. If you require() a file that has export default, the function is on .default.

CAUSE:
cause: first argument to app.use() is an object, not a function -> taken as the mount path, thrown away. nothing left -> error. so it says none was given although one was
in our script auth.js exports an object, app.use(auth) fails and app.use(auth.requireUser) works
look-alike with no message: app.use(express.json) with the brackets left off. express.json is itself a function, so app.use accepts it. app starts, then a POST gets no answer (our test waited 1.5 seconds). write express.json()

STORIES:
- as the only argument, undefined gives the identical message, app.use(undefined) (Express 5.3.0 and 4.22.3). so does { default: fn }, and an empty array. message can't tell you which one you have. print what you're passing
- path in front, app.use('/api', {}): other message. Express 5.3.0 "argument handler must be a function", Express 4.22.3 "Router.use() requires a middleware function but got a Object". path is a real path there, so the bad value isn't thrown away, router package checks it
- app.use('/api') with only a path: same message, and there it's literally true, nothing was given
