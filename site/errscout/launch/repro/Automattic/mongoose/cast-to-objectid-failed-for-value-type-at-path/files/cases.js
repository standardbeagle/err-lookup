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
  await mongoose.disconnect();
})();
