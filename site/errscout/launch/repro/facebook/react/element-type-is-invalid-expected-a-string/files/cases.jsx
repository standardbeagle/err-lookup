import React, { useState, useEffect, useMemo } from 'react';
import { renderToString } from 'react-dom/server';

console.error = () => {}; // React's own warnings would mix with the results
const on = 'React ' + React.version;
function show(call, element) {
  let result;
  try { result = 'renders ' + (renderToString(typeof element === 'function' ? element() : element) || 'nothing'); } catch (e) { result = `${e.name}: ${e.message}`; }
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}


import * as ui from './Button.jsx';
const { Button } = ui;
const el = (type) => React.createElement(type);
show('ui.default, from a file without a default export', () => el(ui.default));
show('ui.Buton, a misspelled name', () => el(ui.Buton));
show('ui, the whole module', () => el(ui));
show('ui.Button', () => el(ui.Button));
show('null', () => el(null));
show('{ Button }, an object holding the component', () => el({ Button }));
show('<Button />, an element and not the component', () => el(<Button />));
show('a number, 5', () => el(5));
show('true', () => el(true));
show('[Button], an array', () => el([Button]));
show("'' , an empty string", () => el(''));
show("'button', a string", () => el('button'));
show('React.memo(Button)', () => el(React.memo(Button)));
show('React.memo(undefined)', () => el(React.memo(undefined)));
show('import("./Button.jsx"), a promise', () => el(import('./Button.jsx')));
function Page() { const Icon = ui.Icon; return <div><Icon /></div>; }
show('<Page />, where Page renders an undefined Icon', <Page />);
