We ran a script with `{user}` between the `p` tags, and `user` turned out to be an object with keys `name` and `age`. Render a field like `{user.name}`, not the whole object. For a list of objects, use `.map()` and return an element for each. The message names the keys, so search your code for something that has them.

React renders text, numbers, elements, and lists of those, but a plain object has no obvious way to look on a page, so it stops. The advice in the message to use an array is only for lists: `[user]`, an array holding the object, fails the same way.

Write `function Greeting(name)` without braces and `name` gets all the props, so `<Greeting name="Ada" />` fails with `object with keys {name}`. A `Date` fails as `[object Date]`, an `Error` as `[object Error]`, with no keys listed. `toISOString()` and `.message` give text.
