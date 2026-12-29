Move the hook into the body of a function component, right at the top level, and not inside a handler, a timeout or a class. If it's already there, you may have two copies of React. Run `npm ls react` to find out, and check that `react` and `react-dom` are the same version. If it's a library bringing its own copy, `react` belongs in that library's `peerDependencies`.

When you call `useState`, it asks React which component is rendering right now. At the top of a file nothing is rendering yet, so the answer is `null`, and that's where the second line comes from: `TypeError: Cannot read properties of null (reading 'useState')`. It's the same mistake, and some logs only show you that line.

With a second copy of React you get the same two lines even though your code is right. The renderer sets up one copy and your hook asks the other. A hook also fails if you call it after an `await`, in a function your component calls, because the render is over by the time you get there.

Some of the rows in the table render fine and still break the rules. A hook inside `useMemo` gets you a warning in the console. `{Menu()}` puts `Menu`'s hooks into the component around it. And a hook in an `if` is fine until the condition changes. When ours did, React lost track of the hooks and stopped with another `TypeError`.
