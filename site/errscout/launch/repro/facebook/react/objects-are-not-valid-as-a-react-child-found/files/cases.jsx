import React, { useState, useEffect, useMemo } from 'react';
import { renderToString } from 'react-dom/server';

console.error = () => {}; // React's own warnings would mix with the results
const on = 'React ' + React.version;
function show(call, element) {
  let result;
  try { result = 'renders ' + (renderToString(typeof element === 'function' ? element() : element) || 'nothing'); } catch (e) { result = `${e.name}: ${e.message}`; }
  console.log(JSON.stringify({ on, call, result: result.split('\n')[0] }));
}


const user = { name: 'Ada', age: 36 };
show('<p>{user}</p>', <p>{user}</p>);
show('<p>{{ name }}</p>, one pair of braces too many', () => { const name = 'Ada'; return <p>{{ name }}</p>; });
show('<p>{new Date(0)}</p>', <p>{new Date(0)}</p>);
show('<p>{new Date(0).toISOString()}</p>', <p>{new Date(0).toISOString()}</p>);
show("<p>{new Error('no network')}</p>", <p>{new Error('no network')}</p>);
show("<p>{new Error('no network').message}</p>", <p>{new Error('no network').message}</p>);
show('<p>{[user]}</p>', <p>{[user]}</p>);
show("<p>{['a', 'b']}</p>", <p>{['a', 'b']}</p>);
show("<p>{new Set(['a', 'b'])}</p>", <p>{new Set(['a', 'b'])}</p>);
show("<p>{new Map([['a', 1]])}</p>", <p>{new Map([['a', 1]])}</p>);
show('<p>{JSON.stringify(user)}</p>', <p>{JSON.stringify(user)}</p>);
show('<p>{{}}</p>, an empty object', <p>{{}}</p>);
show('<p>{/ab/}</p>, a regular expression', <p>{/ab/}</p>);
show('<p>{() => 1}</p>, a function', <p>{() => 1}</p>);
show('<p>{true}</p>', <p>{true}</p>);
show('<p>{null}</p>', <p>{null}</p>);
show('<p>{10n}</p>', <p>{10n}</p>);
function Greeting(name) { return <b>{name}</b>; }
show('function Greeting(name), props not taken apart, used as <Greeting name="Ada" />', <Greeting name="Ada" />);
async function Load() { return <b>hi</b>; }
show('an async function component', <Load />);
