Look at the value in the message. If it's a word from one of your own URLs, like `"new"`, your `/users/:id` route caught it first, so put `/users/new` above it. After that, check any id that comes from outside with `mongoose.isObjectIdOrHexString(id)`, and answer 404 when it says `false`.

An `ObjectId` is written as 24 hex characters, and Mongoose tries to turn whatever you give it into one before it asks the database anything. It can't do that with `"new"`, so the query stops with a `CastError`. If you give `findById` 24 hex characters that don't belong to anybody, you get no error at all, just `null`. So you need two checks, one for the format and one for `null`.

The path at the end of the message is the field it was working on, and that isn't always `"_id"`. With `findOne({ team: "red" })` you get `at path "team"`, and `save()` puts the same words inside a `ValidationError`.

The quotes around the value are useful, because they let you spot a stray space at the end, or a colon in front like `":64b7..."`. If you see `"undefined"` in there with `type string`, then something put a missing id into a URL. A real `undefined` doesn't raise anything, and `findById(undefined)` just gives you `null`.
