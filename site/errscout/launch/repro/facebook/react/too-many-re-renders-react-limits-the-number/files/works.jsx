import { useState } from 'react';
import { renderToString } from 'react-dom/server';

function Menu() {
  const [open, setOpen] = useState(false);
  return <button onClick={() => setOpen(!open)}>Menu</button>;
}
console.log(renderToString(<Menu />));
