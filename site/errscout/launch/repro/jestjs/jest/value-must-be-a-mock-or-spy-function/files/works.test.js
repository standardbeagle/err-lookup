const mailer = require('./mailer');

test('sends a mail', () => {
  const send = jest.spyOn(mailer, 'send');
  mailer.send('ada@example.com');
  expect(send).toHaveBeenCalledWith('ada@example.com');
});
