import './dom.js';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

let renders = 0;
function Total({ prices }) {
  renders++;
  const [total, setTotal] = useState(0);
  const options = { currency: 'EUR' }; // a new object on every render
  useEffect(() => {
    setTotal((t) => t + prices.length);
  }, [options.currency, prices.length]);
  return <b>{total}</b>;
}

createRoot(document.getElementById('root')).render(<Total prices={[1, 2]} />);
setTimeout(() => {
  console.log(renders, 'renders in 200 ms');
  process.exit();
}, 200);
