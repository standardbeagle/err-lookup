Another program is already sitting on the port Vite wants to grab. Stop it, which is often an older Vite still running in another terminal, or drop `strictPort: true` from your Vite config if you don't need that exact port and let it pick the next free one.

The other program doesn't have to be on the same address. Ours was listening on `0.0.0.0` while Vite wanted `127.0.0.1`, and we got the same error. `vite preview` has its own port, `4173`, and its own `strictPort` under `preview`, giving the same message with `4173` in it.

Vite only stops on a busy port when `strictPort` is true. Without it, Vite logs "Port 5173 is in use, trying another one..." and starts on `5174`. Just remember that your address changes when that happens. Anything with the old port written in, like a login redirect, an allowed-origins list, or a desktop shell that opens a fixed URL, still points at the other program.
