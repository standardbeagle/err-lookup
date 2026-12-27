import { renderToString } from 'react-dom/server';

const user = { name: 'Ada', age: 36 };
console.log(renderToString(<p>{user.name}</p>));
