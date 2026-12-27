import React, { useState, useEffect, useMemo } from 'react';
import { renderToString } from 'react-dom/server';

console.error = () => {}; // React's own warnings would mix with the results
const on = 'React ' + React.version;
function show(call, element) {
  let result;
  try { result = 'renders ' + (renderToString(typeof element === 'function' ? element() : element) || 'nothing'); } catch (e) { result = `${e.name}: ${e.message}`; }
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}


let renders = 0;
const button = (make) => function B() { renders++; const [v, set] = useState(0); return <button onClick={make(v, set)}>{v}</button>; };
const run = (call, C) => { renders = 0; show(call, <C />); };
run('onClick={set(v + 1)}', button((v, set) => set(v + 1)));
console.log(JSON.stringify({ on, call: 'how many times that component ran before the error', result: String(renders) }));
run('onClick={set(1)}, the same value every time', button((v, set) => set(1)));
run('onClick={set(0)}, the value it already has', button((v, set) => set(0)));
run('onClick={() => set(v + 1)}', button((v, set) => () => set(v + 1)));
run('onClick={set}', button((v, set) => set));
run('set(v + 1) in the component body', function A() { const [v, set] = useState(0); set(v + 1); return <b>{v}</b>; });
run('if (v < 3) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 3) set(v + 1); return <b>{v}</b>; });
run('if (v < 24) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 24) set(v + 1); return <b>{v}</b>; });
run('if (v < 25) set(v + 1) in the component body', function A() { const [v, set] = useState(0); if (v < 25) set(v + 1); return <b>{v}</b>; });
run('set([]) in the component body', function A() { const [v, set] = useState([]); set([]); return <b>{v.length}</b>; });
run('set(v + 1) inside useMemo', function A() { const [v, set] = useState(0); useMemo(() => set(v + 1), [v]); return <b>{v}</b>; });
run('set(v + 1) inside useEffect; effects do not run on the server', function A() { const [v, set] = useState(0); useEffect(() => set(v + 1)); return <b>{v}</b>; });
