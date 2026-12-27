Check the function you hand to `expect`, because Jest can only count calls to a function it has wrapped. If it isn't wrapped, add `jest.spyOn(mailer, "send")` before the call runs, and pass `expect` the function itself, `expect(mailer.send)`, not the result of calling it.

In the failing test we ran, `mailer.send` was just the plain function, so nothing was sitting in front of it recording its calls while the code ran. The error message prints what it got instead under `Received has type`. There's a catch: `jest.spyOn` still runs the real function underneath. If `send` really sends mail, the test will send mail too. Add `.mockReturnValue(...)` or `.mockImplementation(...)` to stop that from happening.

`jest.mock('./mailer')` replaces every function in the module with a mock, so that passes. With a factory of your own, `jest.mock('./mailer', () => ({ send: () => 'sent' }))`, you get exactly what you wrote: a plain function, and this error. Write `send: jest.fn()` there.

Destructuring can catch you too. Writing `const { send } = m` before `jest.spyOn` hangs onto the old function, so `expect(send)` fails while `expect(m.send)` works. Forgetting the `()` in `expect(jest.fn)` fails too, since `jest.fn` makes mocks but isn't one itself. And once `mockRestore()` runs, the function drops right back to being the plain one, so run your check before you restore it.
