FIX TERMS: npm ls react

THE FIX IN WORDS:
Move the hook into the body of a function component, at the top level, not in a handler, a timeout or a class. If it is there already, you may have two copies of React: run npm ls react and get it down to one.

CAUSE:
cause: useState asks React which component is rendering right now. at the top of a file there is none, so it finds null
that's why a second line follows, TypeError: Cannot read properties of null (reading 'useState'). it's the same mistake. some logs only show that one

STORIES:
- a second copy of React gives the same two lines although the code is right. the renderer sets up one copy and your hook asks the other
- a hook in render() of a class component gives this error without the TypeError
- calling Menu() as a plain function outside a render fails. {Menu()} inside another component works, and the hooks then belong to that component
- a hook in an event handler fails when you click, not when the page loads
- after an await in an async function it fails too, the render is over by then
- inside useMemo React says something else: Do not call Hooks inside useEffect(...), useMemo(...), or other built-in Hooks
