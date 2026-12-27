const mongoose = require('mongoose');

const User = mongoose.model('User', new mongoose.Schema({ name: String }));

async function main() {
  await mongoose.connect('mongodb://localhost:27017/errscout_demo');
  const id = 'new'; // what req.params.id holds when /users/:id catches /users/new
  if (!mongoose.isObjectIdOrHexString(id)) return console.log('404: no such user');
  console.log(await User.findById(id));
}
main().catch((e) => { console.error(`${e.name}: ${e.message}`); process.exitCode = 1; }).finally(() => mongoose.disconnect());
