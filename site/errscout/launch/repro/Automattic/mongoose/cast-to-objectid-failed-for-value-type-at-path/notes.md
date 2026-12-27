FIX TERMS: mongoose.isObjectIdOrHexString

THE FIX IN WORDS:
Look at the value in the message. If it is a word from your URL, such as "new", put the route /users/new above /users/:id. Then check ids that come from outside with mongoose.isObjectIdOrHexString(id), and answer 404 when it says false.

CAUSE:
cause: an ObjectId is written as 24 hex characters. Mongoose tries to turn what you pass into one before it asks the database, and "new" can't be turned into one
24 hex characters that belong to nobody are no error: findById gives null. so you need both checks, one for the format and one for null

STORIES:
- the message shows the value in quotes, so a stray space at the end or a colon in front (":64b7...") can be seen there
- "undefined" with quotes around it, type string: something put a missing id into a URL. a real undefined raises nothing, findById(undefined) gives null
- an object in place of an id: findById({ id: "..." }) fails, findById({ _id: "..." }) is accepted
- the path at the end is the field. findOne({ team: "red" }) says at path "team", so it isn't always _id
- in save() the same text arrives inside a ValidationError: User validation failed
