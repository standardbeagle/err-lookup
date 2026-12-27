FIX TERMS: onClick={() => setOpen(!open)}

THE FIX IN WORDS:
Look for a setter that is called during render. In a handler, pass a function: onClick={() => setOpen(!open)}, not onClick={setOpen(!open)}. In the component body, move the call into an event handler, or put a condition on it that becomes false.

CAUSE:
cause: onClick={setOpen(!open)} calls setOpen while the component renders, before anyone clicks. setting state during a render makes React run the component again, which calls it again
our component ran 26 times before React gave up

STORIES:
- setting the value it already has does not help. onClick={set(0)} with the state at 0 gave the same error
- a setter in the component body is allowed if it stops. with if (v < 3) ours rendered 3, and it still worked with 25. without a condition it failed
- a setter inside useMemo fails the same way, because useMemo runs during render
- onClick={set} with nothing after it raises no error, but then the click event is what gets passed to the setter
- set([]) in the body loops too
