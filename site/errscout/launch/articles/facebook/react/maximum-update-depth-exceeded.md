Find the state setter that runs after every render. In a `useEffect`, give it a list of dependencies and put plain values in it: `[options.currency]`, not `[options]`, when `options` gets built inside the component. Keep the state that the effect sets out of the list. In `componentDidUpdate`, wrap `setState` in a condition.

Every render makes a new `options` object, so React spots a changed dependency, fires the effect, the effect sets state, and that kicks off another render. With `useEffect`, the message is only logged. In our run, React didn't stop the loop; it was still going after 2000 renders, so the page stays busy. `useLayoutEffect` and `componentDidUpdate` do throw, after 54 and 53 renders.

`onClick={this.toggle()}` in a class component, the case in the Stack Overflow question we link below, also went on without end for us, though React 19 logged a different message: `Cannot update during an existing state transition`. Pass the function without calling it: `onClick={this.toggle}`, or `onClick={() => this.toggle()}` if it needs `this`. In a function component the same slip gives `Too many re-renders`.

`setState` in `componentDidUpdate` is fine with a condition that ends; with `if v < 5`, ours took 6 renders. Setting the same number each time settles, taking 3 renders. Setting `[]` each time doesn't, because every `[]` is a new array.
