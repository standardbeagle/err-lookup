import React, { useState, useMemo } from 'react';
import * as Other from 'react-copy';
import { renderToString } from 'react-dom/server';

const on = 'React ' + React.version;
async function show(call, run) {
  const logged = [];
  console.error = (m) => logged.push(String(m).split('\n')[0]);
  let result;
  try { result = 'renders ' + await run(); } catch (e) { result = `${e.name}: ${e.message.split('\n')[0]}`; }
  if (logged.length) result = `${logged[0]} Then ${result}`;
  console.log(JSON.stringify({ on, call, result }));
}
const render = (C) => renderToString(<C />);
function Menu() { const [v] = useState('ok'); return <b>{v}</b>; }
await show('in a component', () => render(Menu));
await show('at the top of a file', () => useState(0));
await show('Menu(), the component called as a function, outside any render', () => Menu());
await show('{Menu()} inside another component', () => render(function Page() { return <div>{Menu()}</div>; }));
await show('in a function that a component calls', () => { const useOpen = () => useState('ok')[0]; return render(function A() { return <b>{useOpen()}</b>; }); });
await show('in render() of a class component', () => render(class A extends React.Component { render() { const [v] = useState('ok'); return <b>{v}</b>; } }));
await show('in an event handler, after the render', () => { let click; render(function A() { click = () => useState(0); return <button onClick={click} />; }); return click(); });
await show('in a setTimeout callback', () => new Promise((ok, no) => setTimeout(() => { try { ok(useState(0)); } catch (e) { no(e); } })));
await show('inside useMemo', () => render(function A() { const v = useMemo(() => useState('ok')[0], []); return <b>{v}</b>; }));
await show('in an if, on the first render', () => render(function A() { if (true) { const [v] = useState('ok'); return <b>{v}</b>; } }));
await show('from a second copy of React', () => render(function A() { const [v] = Other.useState('ok'); return <b>{v}</b>; }));
await show('useContext at the top of a file', () => React.useContext(React.createContext('ok')));
await show('after an await in an async function', async () => { await null; return useState('ok')[0]; });
