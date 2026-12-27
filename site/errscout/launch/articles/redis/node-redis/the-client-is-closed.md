Open the client once, when your program starts, with `await client.connect()`, and close it once, when the program ends. Opening and closing it around every request is how two requests end up sharing a client that one of them has just closed.

## Finding out which one you have

If the very first command fails, `connect()` was never called. If it worked for a while, look for a `close()`, `quit()`, `disconnect()` or `destroy()` in a shutdown handler or a `finally` block, since they all leave the client closed.

If nothing in your code closes it, the client did it. Listen for `terminated`, which fires only when reconnecting has stopped for good, and gets the reason:

```
client.on('terminated', (cause) => console.error('gave up on Redis:', cause));
```

The `error` event won't tell you that, because it also fires on every attempt that will be retried. A client that gave up can be opened again with `connect()`.

You don't have to wait for the connection before you send a command. Once `connect()` has been called the client counts as open and queues what you send, unless you set `disableOfflineQueue`, and then the message is `The client is offline`.
