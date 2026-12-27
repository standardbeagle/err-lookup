FIX TERMS: [options.currency]

THE FIX IN WORDS:
Find the state setter that runs after every render. In a useEffect, give it a list of dependencies, and put plain values in it: [options.currency] and not [options], when options is made inside the component. In componentDidUpdate, put a condition around setState.

CAUSE:
cause: options is a new object on every render, so React sees a changed dependency, runs the effect, the effect sets state, and that renders again
with useEffect the message is only logged. React didn't stop the loop in our run, it was still going after 2000 renders, so the page stays busy. useLayoutEffect and componentDidUpdate do throw, after 54 and 53 renders

STORIES:
- setting the same number each time settles, 3 renders. setting [] each time doesn't, because every [] is a new array
- a function made in the component does the same as an object when it is in the list
- an effect that has v in its list and sets v + 1 loops by definition
- onClick={this.toggle()} in a class component, the case in the Stack Overflow question, also went on without end for us, but React 19 logged another message: Cannot update during an existing state transition
- setState in componentDidUpdate is fine with a condition that ends. with if v < 5 ours took 6 renders
