import './dom.js';
import React, { useEffect, useMemo, useState } from 'react';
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
  console.error = (m) => logged.push(String(m));
  let result;
  try { result = 'renders ' + await render(typeof element === 'function' ? element() : element); } catch (e) { result = `${e.name}: ${e.message}`; }
  const depth = logged.find((m) => m.startsWith('Maximum update depth'));
  if (depth) result = 'loops, and React logs: ' + depth.split('. ')[0];
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}
let renders = 0;
const button = (make) => function B() { renders++; const [v, set] = useState(0); return <button onClick={make(v, set)}>{v}</button>; };
const run = (call, C) => { renders = 0; return show(call, <C />); };
await run('onClick={set(v + 1)}', button((v, set) => set(v + 1)));
console.log(JSON.stringify({ on, call: 'how many times that component ran before the error', result: String(renders) }));
await run('onClick={set(1)}, the same value every time', button((v, set) => set(1)));
await run('onClick={set(0)}, the value it already has', button((v, set) => set(0)));
await run('onClick={() => set(v + 1)}', button((v, set) => () => set(v + 1)));
await run('onClick={set}', button((v, set) => set));
await run('set(v + 1) in the component body', function A() { const [v, set] = useState(0); set(v + 1); return <b>{v}</b>; });
await run('if (v < 3) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 3) set(v + 1); return <b>{v}</b>; });
await run('if (v < 24) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 24) set(v + 1); return <b>{v}</b>; });
await run('if (v < 25) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 25) set(v + 1); return <b>{v}</b>; });
await run('set([]) in the component body', function A() { const [v, set] = useState([]); set([]); return <b>{v.length}</b>; });
await run('set(v + 1) inside useMemo', function A() { const [v, set] = useState(0); useMemo(() => set(v + 1), [v]); return <b>{v}</b>; });
await run('set(v + 1) inside useEffect, no list', function A() { const [v, set] = useState(0); useEffect(() => set(v + 1)); return <b>{v}</b>; });
process.exit();
