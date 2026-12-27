const express = require('express');
const auth = require('./auth'); // an object holding a function, not a function

const app = express();
app.use(auth);
