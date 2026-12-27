// The two packages behind expect() and jest.fn(), used without the test runner.
const { expect } = require('expect');
const jest = require('jest-mock');
const on = 'Jest ' + require('jest/package.json').version;
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const { spawnSync } = require('node:child_process');
function show(call, run) {
  let result = 'passes';
  try { const r = run(); if (r) result = r; } catch (e) {
    const lines = plain(e.message).split('\n').filter(Boolean);
    result = `${e.name}: ${lines.find((l) => /must be|error/.test(l) && !l.startsWith('expect')) ?? lines.join(' ')}`;
    const got = lines.find((l) => l.startsWith('Received has')); if (got) result += ` (${got})`;
  }
  console.log(JSON.stringify({ on, call, result }));
}
const make = () => ({ send: (to) => `sent to ${to}` });
show('expect(m.send).toHaveBeenCalled(), a plain function', () => { const m = make(); m.send(); expect(m.send).toHaveBeenCalled(); });
show('expect(m.send()).toHaveBeenCalled(), called by mistake', () => { const m = { send: jest.fn(() => 'sent') }; expect(m.send()).toHaveBeenCalled(); });
show('expect(undefined).toHaveBeenCalled()', () => expect(undefined).toHaveBeenCalled());
show('expect(jest.fn).toHaveBeenCalled(), () forgotten', () => expect(jest.fn).toHaveBeenCalled());
show('expect(m.send).not.toHaveBeenCalled(), a plain function', () => expect(make().send).not.toHaveBeenCalled());
show("jest.spyOn(m, 'send'), then expect(m.send)", () => { const m = make(); jest.spyOn(m, 'send'); m.send(); expect(m.send).toHaveBeenCalled(); });
show('m.send = jest.fn(), then expect(m.send)', () => { const m = make(); m.send = jest.fn(); m.send(); expect(m.send).toHaveBeenCalled(); });
show('const { send } = m before jest.spyOn, then expect(send)', () => { const m = make(); const { send } = m; jest.spyOn(m, 'send'); send(); expect(send).toHaveBeenCalled(); });
show('the same send(), then expect(m.send)', () => { const m = make(); const { send } = m; jest.spyOn(m, 'send'); send(); expect(m.send).toHaveBeenCalled(); });
show('jest.spyOn first, then const { send } = m and expect(send)', () => { const m = make(); jest.spyOn(m, 'send'); const { send } = m; send(); expect(send).toHaveBeenCalled(); });
show('after mockRestore(), expect(m.send)', () => { const m = make(); const spy = jest.spyOn(m, 'send'); m.send(); spy.mockRestore(); expect(m.send).toHaveBeenCalled(); });
show("does jest.spyOn(m, 'send') still run the real function?", () => { const m = make(); jest.spyOn(m, 'send'); return m.send('Ada'); });
show("jest.spyOn(m, 'send').mockReturnValue('nothing sent')", () => { const m = make(); jest.spyOn(m, 'send').mockReturnValue('nothing sent'); return m.send('Ada'); });
show('expect(jest.fn()).toHaveBeenCalled(), never called', () => expect(jest.fn()).toHaveBeenCalled());
// jest.mock needs the test runner, and a file for each mock.
for (const file of ['automock.test.js', 'factory.test.js']) {
  const report = JSON.parse(spawnSync('npx', ['jest', '--json', file], { encoding: 'utf8' }).stdout);
  const [test] = report.testResults[0].assertionResults;
  show(test.title, () => { if (test.status === 'failed') throw new Error(plain(test.failureMessages[0]).replace(/^Error: /, '')); });
}
