import './dom.js';
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

const on = 'React ' + React.version + ' in jsdom';
/** Renders in jsdom. Gives the HTML, or throws what React threw. */
async function render(element, act) {
  const thrown = [];
  const box = document.createElement('div');
  const root = createRoot(box, { onUncaughtError: (e) => thrown.push(e) });
  root.render(element);
  await new Promise((r) => setTimeout(r, 50));
  if (act) { act(box); await new Promise((r) => setTimeout(r, 50)); }
  const html = box.innerHTML;
  root.unmount();
  if (thrown.length) throw thrown[0];
  return html || 'nothing';
}
async function show(call, element, act) {
  const logged = [];
  console.error = (m) => logged.push(String(m));
  let result;
  try { result = 'renders ' + await render(element, act); } catch (e) { result = `${e.name}: ${e.message}`; }
  result = result.replace(/\{_reactName.*\}/, '{_reactName, …}'); // the event has 30 keys
  const depth = logged.find((m) => m.startsWith('Maximum update depth'));
  if (depth) result = 'loops, and React logs: ' + depth.split('. ')[0];
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}
let renders = 0;
const button = (make) => function B() { renders++; const [v, set] = useState(0); return <button onClick={make(v, set)}>{v}</button>; };
const run = (call, C, act) => { renders = 0; return show(call, <C />, act); };
await run('onClick={set(v + 1)}', button((v, set) => set(v + 1)));
console.log(JSON.stringify({ on, call: 'how many times that component ran before the error', result: String(renders) }));
await run('onClick={set(1)}, the same value every time', button((v, set) => set(1)));
await run('onClick={set(0)}, the value it already has', button((v, set) => set(0)));
await run('onClick={() => set(v + 1)}', button((v, set) => () => set(v + 1)));
await run('onClick={set}', button((v, set) => set));
await run('onClick={set}, then a click', button((v, set) => set), (box) => box.firstChild.click());
await run('set(v + 1) in the component body', function A() { const [v, set] = useState(0); set(v + 1); return <b>{v}</b>; });
await run('if (v < 3) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 3) set(v + 1); return <b>{v}</b>; });
await run('if (v < 25) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 25) set(v + 1); return <b>{v}</b>; });
await run('if (v < 26) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 26) set(v + 1); return <b>{v}</b>; });
await run('set([]) in the component body', function A() { const [v, set] = useState([]); set([]); return <b>{v.length}</b>; });
await run('set(v + 1) inside useMemo', function A() { const [v, set] = useState(0); useMemo(() => set(v + 1), [v]); return <b>{v}</b>; });
await run('set(v + 1) inside useEffect, no list', function A() { const [v, set] = useState(0); useEffect(() => set(v + 1)); return <b>{v}</b>; });
process.exit();
