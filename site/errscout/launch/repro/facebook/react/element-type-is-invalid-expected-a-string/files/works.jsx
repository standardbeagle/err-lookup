import { renderToString } from 'react-dom/server';
import { Button } from './Button.jsx';

console.log(renderToString(<Button />));
