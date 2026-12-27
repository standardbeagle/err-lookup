FIX TERMS: {user.name}; .map(

THE FIX IN WORDS:
Render a field and not the whole object: {user.name}. For a list of objects, map over it and return an element for each. The message lists the keys of the object it found, so search your code for something with those keys.

CAUSE:
cause: React can render text, numbers, elements and lists of those. a plain object has no obvious way to look on a page, so React stops
in our script user has the keys name and age, and {user} sits between the p tags

STORIES:
- two pairs of braces, <p>{{ name }}</p>, make an object with one key. the message says object with keys {name}
- a component written as function Greeting(name) without braces gets all its props in name. used as <Greeting name="Ada" />, it fails with object with keys {name}
- a Date fails as [object Date] and an Error as [object Error], no keys listed. toISOString() and .message give text
- the advice to use an array is only for lists: [user], an array holding the object, fails with the same message
- a function between the tags raises nothing and shows nothing. true and null show nothing either
- a Set of strings rendered fine for us, and so did a Map
