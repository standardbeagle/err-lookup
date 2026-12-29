Look for a state setter that gets called while the component renders. In a click handler, pass a function, `onClick={() => setOpen(!open)}`, and not a call, `onClick={setOpen(!open)}`. If the call is in the body of the component, move it into an event handler, or put it behind a condition that stops being true.

With `onClick={setOpen(!open)}`, nobody has to click anything. `setOpen` runs while the component is rendering, so React renders it again, and that calls `setOpen` again. React puts up with 25 repeats in one render. Then it tries the whole render again before it gives up, so our counter got to 53.

You might think it's safe to set the value it already has, but it isn't. `onClick={set(0)}` gave us the same error with the state already at 0. A setter inside `useMemo` fails too, because `useMemo` runs during the render. And `onClick={set}`, with nothing after it, looks fine until somebody clicks. Then the click event becomes your state, and when we rendered that we got `Objects are not valid as a React child`.

A setter in a `useEffect` with no dependency list can loop as well, if it sets a new value every time. React has another message for that one, `Maximum update depth exceeded`.
