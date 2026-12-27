import { useState } from 'react';
import { renderToString } from 'react-dom/server';

const [open, setOpen] = useState(false); // outside the component
function Menu() {
  return <button onClick={() => setOpen(!open)}>Menu</button>;
}
console.log(renderToString(<Menu />));
