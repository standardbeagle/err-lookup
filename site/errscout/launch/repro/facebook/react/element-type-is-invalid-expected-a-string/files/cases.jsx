import './dom.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import * as ui from './Button.jsx';

const on = 'React ' + React.version + ' in jsdom';
/** Renders in jsdom. Gives the HTML, or throws what React threw. */
async function render(element) {
  const thrown = [];
  const box = document.createElement('div');
  const root = createRoot(box, { onUncaughtError: (e) => thrown.push(e) });
  root.render(element);
  await new Promise((r) => setTimeout(r, 50));
  const html = box.innerHTML;
  root.unmount();
  if (thrown.length) throw thrown[0];
  return html || 'nothing';
}
console.error = () => {}; // React's own warnings would mix with the results
async function show(call, element) {
  let result;
  try { result = 'renders ' + await render(typeof element === 'function' ? element() : element); } catch (e) { result = `${e.name}: ${e.message}`; }
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}
const { Button } = ui;
const el = (type) => React.createElement(type);
await show('ui.default, from a file without a default export', () => el(ui.default));
await show('ui.Buton, a misspelled name', () => el(ui.Buton));
await show('ui, the whole module', () => el(ui));
await show('ui.Button', () => el(ui.Button));
await show('null', () => el(null));
await show('{ Button }, an object holding the component', () => el({ Button }));
await show('<Button />, an element and not the component', () => el(<Button />));
await show('a number, 5', () => el(5));
await show('true', () => el(true));
await show('[Button], an array', () => el([Button]));
await show("'' , an empty string", () => el(''));
await show("'button', a string", () => el('button'));
await show('React.memo(Button)', () => el(React.memo(Button)));
await show('React.memo(undefined)', () => el(React.memo(undefined)));
await show('import("./Button.jsx"), a promise', () => el(import('./Button.jsx')));
function Page() { const Icon = ui.Icon; return <div><Icon /></div>; }
await show('<Page />, where Page renders an undefined Icon', <Page />);
process.exit();
