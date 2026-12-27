FIX TERMS: jest.spyOn

THE FIX IN WORDS:
Jest can only count calls to a function it has wrapped. Before the call, use jest.spyOn(mailer, "send"), and pass expect the function itself, without brackets.

CAUSE:
cause: mailer.send is the plain function, nothing recorded its calls. the message says what it got under Received has type
jest.spyOn still runs the real function. if send really sends mail, the test will too. add .mockReturnValue(...) or .mockImplementation(...) to stop that

STORIES:
- expect(m.send()) with brackets hands expect the return value. the message says Received has type: string
- const { send } = m before jest.spyOn keeps the old function. expect(send) fails, expect(m.send) works
- after mockRestore() the function is the plain one again, so check before you restore
- .not.toHaveBeenCalled() on a plain function fails as well, it doesn't pass by accident
- expect(jest.fn), brackets forgotten, fails too: jest.fn makes mocks but isn't one
