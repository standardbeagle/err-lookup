A state setter is being called while the component renders. In a handler, pass a function: `onClick={() => setOpen(!open)}`, not `onClick={setOpen(!open)}`. If the call is in the component body instead, move it into an event handler, or put a condition on it that becomes false.

In the failing case, `onClick={setOpen(!open)}` calls `setOpen` while the component is rendering, before anyone ever clicks. Setting state during a render makes React run the component again, which then calls `setOpen` all over again. React allows 25 repeats in one render. It then tries the whole render again before it gives up, so our counter reached 53.

Setting the value the state already has doesn't help: `onClick={set(0)}` with the state at 0 gave us the same error. A setter inside `useMemo` fails the same way, because `useMemo` runs during render. Writing `onClick={set}` with nothing after it raises no error until someone clicks: then the click event becomes the state. Rendering that state failed in our run with `Objects are not valid as a React child`.

A setter in a `useEffect` with no dependency list loops too if it sets a new value each time, but React has another message for that one: `Maximum update depth exceeded`.
