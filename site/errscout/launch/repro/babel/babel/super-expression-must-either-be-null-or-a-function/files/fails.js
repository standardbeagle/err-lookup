import React from 'react';
import { renderToString } from 'react-dom/server';

class App extends React.component {
  render() {
    return <h1>hello</h1>;
  }
}
console.log(renderToString(<App />));
