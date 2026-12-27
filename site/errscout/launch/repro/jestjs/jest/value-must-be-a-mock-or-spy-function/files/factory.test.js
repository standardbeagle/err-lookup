jest.mock('./mailer', () => ({ send: () => 'sent' }));
const mailer = require('./mailer');

test("jest.mock('./mailer', factory), where the factory returns a plain function", () => {
  mailer.send();
  expect(mailer.send).toHaveBeenCalled();
});
