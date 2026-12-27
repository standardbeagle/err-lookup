import { renderToString } from 'react-dom/server';
import * as ui from './Button.jsx';

const Button = ui.default; // Button.jsx has no default export
console.log(renderToString(<Button />));
