const express = require('express');
const mongoose = require('mongoose');
const on = 'Mongoose ' + mongoose.version;
const User = mongoose.model('User', new mongoose.Schema({ name: String, team: { type: mongoose.ObjectId, ref: 'Team' } }));
const hex = '64b7f3a2c9e77a0012345678';
const show = async (call, run) => {
  let result;
  try { result = 'no error: ' + JSON.stringify(await run()); } catch (e) { result = `${e.name}: ${e.message}`; }
  console.log(JSON.stringify({ on, call, result }));
};
(async () => {
  await mongoose.connect('mongodb://localhost:27017/errscout_demo');
  await show(`User.findById('${hex}'), 24 hex characters, no such user`, () => User.findById(hex));
  await show(`User.findById('${hex} '), a space at the end`, () => User.findById(hex + ' '));
  await show(`User.findById(':${hex}'), a colon typed into the URL`, () => User.findById(':' + hex));
  await show("User.findById('undefined')", () => User.findById('undefined'));
  await show('User.findById(undefined)', () => User.findById(undefined));
  await show('User.findById(null)', () => User.findById(null));
  await show("User.findById('')", () => User.findById(''));
  await show("User.findById('123')", () => User.findById('123'));
  await show('User.findById(123)', () => User.findById(123));
  await show("User.findById('hello world!'), 12 characters", () => User.findById('hello world!'));
  await show(`User.findById({ id: '${hex}' })`, () => User.findById({ id: hex }));
  await show(`User.findById({ _id: '${hex}' })`, () => User.findById({ _id: hex }));
  await show("User.findOne({ team: 'red' })", () => User.findOne({ team: 'red' }));
  await show("new User({ team: 'red' }).save()", () => new User({ team: 'red' }).save());
  for (const v of ['hello world!', '123', hex]) {
    await show(`mongoose.isValidObjectId('${v}')`, () => mongoose.isValidObjectId(v));
    await show(`mongoose.isObjectIdOrHexString('${v}')`, () => mongoose.isObjectIdOrHexString(v));
  }
  await show('mongoose.isValidObjectId(123)', () => mongoose.isValidObjectId(123));
  await show(`mongoose.isValidObjectId({ _id: '${hex}' })`, () => mongoose.isValidObjectId({ _id: hex }));
  await show(`mongoose.isObjectIdOrHexString({ _id: '${hex}' })`, () => mongoose.isObjectIdOrHexString({ _id: hex }));
  const routes = {
    '/users/:id': async (req, res) => res.json(await User.findById(req.params.id)),
    '/users/new': (req, res) => res.send('the form for a new user'),
  };
  for (const order of [['/users/:id', '/users/new'], ['/users/new', '/users/:id']]) {
    const app = express();
    for (const path of order) app.get(path, routes[path]);
    app.use((err, req, res, next) => res.status(500).send(`${err.name}: ${err.message}`));
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const answer = await fetch(`http://127.0.0.1:${server.address().port}/users/new`);
    console.log(JSON.stringify({ on, call: `GET /users/new in Express, with ${order[0]} declared first`, result: await answer.text() }));
    server.close();
  }
  await mongoose.disconnect();
})();
