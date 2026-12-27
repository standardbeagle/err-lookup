import './dom.js';
import React from 'react';
import { createRoot } from 'react-dom/client';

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
async function show(call, element) {
  const logged = [];
  console.error = (m) => logged.push(String(m).split('. ')[0]);
  let result;
  try { result = 'renders ' + await render(typeof element === 'function' ? element() : element); } catch (e) { result = `${e.name}: ${e.message}`; }
  if (result.startsWith('renders') && logged.length) result += ` and React logs: ${logged[0]}`;
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}
const user = { name: 'Ada', age: 36 };
await show('<p>{user}</p>', <p>{user}</p>);
await show('<p>{{ name }}</p>, one pair of braces too many', () => { const name = 'Ada'; return <p>{{ name }}</p>; });
await show('<p>{new Date(0)}</p>', <p>{new Date(0)}</p>);
await show('<p>{new Date(0).toISOString()}</p>', <p>{new Date(0).toISOString()}</p>);
await show("<p>{new Error('no network')}</p>", <p>{new Error('no network')}</p>);
await show("<p>{new Error('no network').message}</p>", <p>{new Error('no network').message}</p>);
await show('<p>{[user]}</p>', <p>{[user]}</p>);
await show('<ul>{[user].map((u) => <li key={u.name}>{u.name}</li>)}</ul>', <ul>{[user].map((u) => <li key={u.name}>{u.name}</li>)}</ul>);
await show("<p>{['a', 'b']}</p>", <p>{['a', 'b']}</p>);
await show("<p>{new Set(['a', 'b'])}</p>", <p>{new Set(['a', 'b'])}</p>);
await show("<p>{new Map([['a', 1]])}</p>", <p>{new Map([['a', 1]])}</p>);
await show('<p>{JSON.stringify(user)}</p>', <p>{JSON.stringify(user)}</p>);
await show('<p>{{}}</p>, an empty object', <p>{{}}</p>);
await show('<p>{/ab/}</p>, a regular expression', <p>{/ab/}</p>);
await show('<p>{() => 1}</p>, a function', <p>{() => 1}</p>);
await show('<p>{true}</p>', <p>{true}</p>);
await show('<p>{null}</p>', <p>{null}</p>);
await show('<p>{10n}</p>', <p>{10n}</p>);
function Greeting(name) { return <b>{name}</b>; }
await show('function Greeting(name), props not taken apart, used as <Greeting name="Ada" />', <Greeting name="Ada" />);
async function Load() { return <b>hi</b>; }
await show('an async function component', <Load />);
process.exit();
