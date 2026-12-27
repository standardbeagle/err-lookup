Read what comes after "but got" in the error. If it says `undefined`, the import found nothing, so check your braces against the export: `export function Button` goes with `import { Button }`, and `export default` goes with `import Button`. If it says `object`, you ended up with something holding the component, often the whole module, so pull the component out of it.

A JSX tag with a capital letter is a variable. Here it's `undefined` because `Button.jsx` exports `Button` by name, while the script reads its default export. In our script, `ui.default` stands for what a bundler can hand you when you write `import Button from './Button.jsx'`.

A misspelled name on the module gives you that same `undefined`. If the component you wrote is fine, look at what it renders: our `Page` failed because of an undefined `Icon` inside it. Passing `<Button />` where `Button` was wanted gets a hint of its own in the browser: `Did you accidentally export a JSX literal instead of a component?`
