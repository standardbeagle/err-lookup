import './dom.js';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

function Total({ prices }) {
  const [total, setTotal] = useState(0);
  const options = { currency: 'EUR' }; // a new object on every render
  useEffect(() => {
    setTotal((t) => t + prices.length);
  }, [options.currency]);
  return <b>{total}</b>;
}

createRoot(document.getElementById('root')).render(<Total prices={[1, 2]} />);
setTimeout(() => {
  console.log('finished');
  process.exit();
}, 200);
