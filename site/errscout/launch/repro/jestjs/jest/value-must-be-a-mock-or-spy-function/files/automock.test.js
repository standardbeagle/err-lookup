jest.mock('./mailer');
const mailer = require('./mailer');

test("jest.mock('./mailer'), then expect(mailer.send)", () => {
  mailer.send();
  expect(mailer.send).toHaveBeenCalled();
});
