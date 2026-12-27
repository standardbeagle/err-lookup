import './dom.js';
import React, { useEffect, useMemo, useState } from 'react';
import * as Other from 'react-copy';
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
async function show(call, run) {
  const logged = [];
  console.error = (m, ...args) => logged.push(String(m).split('\n')[0].replaceAll('%s', () => args.shift()));
  let result;
  try { result = 'renders ' + await run(); } catch (e) { result = `${e.name}: ${e.message.split('\n')[0]}`; }
  if (logged.length) result = `${logged[0]} Then ${result}`;
  result = result.replace(' This could happen for one of the following reasons:', '');
  console.log(JSON.stringify({ on, call, result }));
}
const renderC = (C) => render(<C />);
function Menu() { const [v] = useState('ok'); return <b>{v}</b>; }
await show('at the top of a file, before anything has rendered', () => useState(0));
await show('in a component', () => render(<Menu />));
await show('at the top of a file, after a first render', () => useState(0));
await show('Menu(), the component called as a function, outside any render', () => Menu());
await show('{Menu()} inside another component', () => renderC(function Page() { return <div>{Menu()}</div>; }));
await show('in a function that a component calls, a custom hook', () => { const useOpen = () => useState('ok')[0]; return renderC(function A() { return <b>{useOpen()}</b>; }); });
await show('in render() of a class component', () => renderC(class A extends React.Component { render() { const [v] = useState('ok'); return <b>{v}</b>; } }));
await show('in an event handler', async () => {
  let failed;
  const box = document.createElement('div');
  createRoot(box).render(<button onClick={() => { try { useState(0); } catch (e) { failed = e; } }} />);
  await new Promise((r) => setTimeout(r, 50));
  box.firstChild.click();
  throw failed;
});
await show('in a setTimeout callback', () => new Promise((ok, no) => setTimeout(() => { try { ok(useState(0)); } catch (e) { no(e); } })));
await show('inside useMemo', () => renderC(function A() { const v = useMemo(() => useState('ok')[0], []); return <b>{v}</b>; }));
await show('in an if, on the first render', () => renderC(function A() { if (true) { const [v] = useState('ok'); return <b>{v}</b>; } }));
await show('in an if that stops being true on a later render', () => renderC(function A() { const [first, setFirst] = useState(true); if (first) useState('ok'); useEffect(() => setFirst(false), []); return <b>ok</b>; }));
await show('from a second copy of React', () => renderC(function A() { const [v] = Other.useState('ok'); return <b>{v}</b>; }));
await show('useContext at the top of a file', () => React.useContext(React.createContext('ok')));
await show('after an await, in an async function the component calls', async () => {
  let failed;
  const load = async () => { await null; useState('ok'); };
  await renderC(function A() { load().catch((e) => { failed = e; }); return <b>ok</b>; });
  throw failed;
});
process.exit();
