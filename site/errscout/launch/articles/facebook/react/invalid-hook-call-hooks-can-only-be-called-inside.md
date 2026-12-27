Move the hook into the body of a function component, right at the top level, rather than inside a handler, a timeout, or a class. If it is already there, you may have two copies of React, so run `npm ls react`. When a library lists its own copy, `react` belongs in that library's `peerDependencies`.

When `useState` runs, it asks React which component is rendering right now. At the top of a file, before anything has rendered, the answer is `null`. That is where the second line comes from, `TypeError: Cannot read properties of null (reading 'useState')`, and it is the same mistake. Some logs only show that line.

A second copy of React prints those same two lines even though your code is right: the renderer sets up one copy, and your hook asks the other. After an `await` it fails as well, because the render is over by the time you get there.

Two rows in the table work and still break the rules. `{Menu()}` puts `Menu`'s hooks into the component around it. A hook in an `if` is fine only until the condition changes: then React lost track of our hooks and stopped with another `TypeError`.
