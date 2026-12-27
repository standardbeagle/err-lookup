Read the last word after "but got" in the error. If it says `undefined`, the import found nothing, so check your braces against the export: `export function Button` goes with `import { Button }`, and `export default` goes with `import Button`. If it says `object`, you ended up with something holding the component, often the whole module, so pull the component out of it.

Other mistakes end in the same two words. A misspelled name on the module gives you that same `undefined`. Meanwhile, an object with the component in it, `{ Button }`, the whole module, and `<Button />` passed where `Button` was wanted all say `got: object`, because an element is an object too.

A JSX tag with a capital letter is a variable. Here it's `undefined` because `Button.jsx` exports `Button` by name, while the script reads its default export. In our script, `ui.default` stands for what a bundler can hand you when you write `import Button from './Button.jsx'`.
