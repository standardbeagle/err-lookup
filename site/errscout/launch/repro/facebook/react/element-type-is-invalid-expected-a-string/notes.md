FIX TERMS: import { Button }; default

THE FIX IN WORDS:
Read the last word after "but got". undefined: the import found nothing, so check braces against the export. A named export needs import { Button }, a default export needs import Button. object: you have something that holds the component, often the whole module, so take the component out of it.

CAUSE:
cause: a JSX tag with a capital letter is a variable. here it is undefined, because Button.jsx exports Button by name and the script reads its default export
in our script ui.default stands for what a bundler can hand you when you write import Button from './Button.jsx'
braces and exports have to match: export function Button goes with import { Button }, export default goes with import Button

STORIES:
- a misspelled name on the module gives the same undefined
- an object with the component in it, { Button }, and the whole module both say got: object
- <Button /> passed where Button was wanted says got: object too. an element is an object
- React.memo(undefined) fails with the same message when it renders, so a wrapped component hides the bad import until then
- the component with the bad import is often not the one you are looking at. a Page that renders an undefined Icon gives the same text
- an unawaited import("./Button.jsx") is a promise and says got: object
