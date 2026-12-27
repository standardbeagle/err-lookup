import './dom.js';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

const on = 'React ' + React.version;
const LIMIT = 2000;
let renders;
const count = () => { if (++renders > LIMIT) throw new Error('stopped by us'); };
async function show(call, C) {
  renders = 0;
  const logged = [], thrown = [];
  const first = (m) => String(m).split(/(?<=\.)\s/)[0];
  console.error = (m) => logged.push(first(m));
  const root = createRoot(document.createElement('div'), { onUncaughtError: (e) => thrown.push(first(e.message)) });
  root.render(<C />);
  // Wait until it renders no more, or passes the limit.
  for (let seen = -1; seen !== renders && renders <= LIMIT;) { seen = renders; await new Promise((r) => setTimeout(r, 300)); }
  root.unmount();
  const max = 'Maximum update depth exceeded.';
  const going = renders > LIMIT ? `still going at ${LIMIT} renders, where we stopped it` : `settles after ${renders} renders`;
  let result = `settles after ${renders} renders`;
  if (thrown.includes(max)) result = `${max} Thrown after ${renders} renders`;
  else if (logged.includes(max)) result = `${max} Only logged; ${going}`;
  else if (renders > LIMIT) result = `no such message; ${going}. Logged: ${logged[0]}`;
  console.log(JSON.stringify({ on, call, result }));
}
await show('useEffect with no list, sets a new number', () => { count(); const [v, set] = useState(0); useEffect(() => { set(v + 1); }); return v; });
await show('useEffect with no list, sets the same number each time', () => { count(); const [v, set] = useState(0); useEffect(() => { set(1); }); return v; });
await show('useEffect with [], sets a new number', () => { count(); const [v, set] = useState(0); useEffect(() => { set(v + 1); }, []); return v; });
await show('useEffect with [v], sets v + 1', () => { count(); const [v, set] = useState(0); useEffect(() => { set(v + 1); }, [v]); return v; });
await show('useEffect with no list, sets []', () => { count(); const [v, set] = useState([]); useEffect(() => { set([]); }); return v.length; });
await show('useEffect with an object made in the component in its list', () => { count(); const [v, set] = useState(0); const o = {}; useEffect(() => { set((x) => x + 1); }, [o]); return v; });
await show('useEffect with a function made in the component in its list', () => { count(); const [v, set] = useState(0); const f = () => {}; useEffect(() => { set((x) => x + 1); }, [f]); return v; });
await show('useLayoutEffect with no list, sets a new number', () => { count(); const [v, set] = useState(0); useLayoutEffect(() => { set(v + 1); }); return v; });
await show('componentDidUpdate calls setState with no condition', class extends React.Component { state = { v: 0 }; componentDidMount() { this.setState({ v: 1 }); } componentDidUpdate() { this.setState({ v: this.state.v + 1 }); } render() { count(); return this.state.v; } });
await show('componentDidUpdate calls setState if v < 5', class extends React.Component { state = { v: 0 }; componentDidMount() { this.setState({ v: 1 }); } componentDidUpdate() { if (this.state.v < 5) this.setState({ v: this.state.v + 1 }); } render() { count(); return this.state.v; } });
await show('onClick={this.toggle()} in a class component', class extends React.Component { state = { open: false }; toggle() { this.setState({ open: !this.state.open }); } render() { count(); return <a onClick={this.toggle()}>x</a>; } });
process.exit();
