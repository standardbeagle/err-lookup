Find the guard that refused, then look at what its `canActivate` returns. Nest runs the guards one after another and stops at the first that isn't true, so log the name and the result at the end of each guard, and the last one you see in the log is the one.

An exception thrown inside a guard keeps its own message. If you see exactly `Forbidden resource`, no guard threw anything, and an expired token or a failed lookup only fits if your guard caught that error and answered `false`.

For an Observable with several values only the last one counts.

## The same words from a gateway or a microservice

Guards on a WebSocket gateway and on a message handler go through the same check. There the error is a `WsException` or an `RpcException` with this message, and not an HTTP 403. A guard written for HTTP that reads the request with `switchToHttp()` won't find the user there, so look at that first if it only fails outside HTTP.
