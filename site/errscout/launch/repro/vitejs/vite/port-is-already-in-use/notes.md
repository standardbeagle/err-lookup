FIX TERMS: strictPort

THE FIX IN WORDS:
Stop the program that has the port, often an older Vite still running in another terminal. If you don't need that exact port, take strictPort: true out of the Vite config and Vite moves to the next free port by itself.

CAUSE:
cause: Vite only stops on a busy port when strictPort is true. without it, it logs "Port 5173 is in use, trying another one..." and starts on 5174
side effect of taking strictPort out: the address changes. anything with the old port written into it, such as a login redirect, an allowed-origins list or a desktop shell that opens a fixed URL, still points at the program that has the old port

STORIES:
- if both 5173 and 5174 are taken it goes on to 5175, and logs a line for each
- port: 0 with strictPort: true asks for any free port, so it starts even while 5173 is busy
- the other program doesn't have to be on the same address. it was listening on 0.0.0.0, Vite wanted 127.0.0.1, same error
- vite preview has its own port, 4173, and its own strictPort under preview. same message with 4173 in it
- two dev servers in middleware mode: no crash, but the second logs "WebSocket server error: Port 24678 is already in use". that's the port for hot reload, and changing server.port doesn't move it
