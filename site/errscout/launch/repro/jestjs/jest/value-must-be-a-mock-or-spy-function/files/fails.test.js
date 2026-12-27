const mailer = require('./mailer');

test('sends a mail', () => {
  mailer.send('ada@example.com');
  expect(mailer.send).toHaveBeenCalledWith('ada@example.com');
});
