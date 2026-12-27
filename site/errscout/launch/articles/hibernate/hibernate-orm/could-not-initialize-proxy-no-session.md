You read a lazy association after its session closed. The message names the entity and its id, `[Library$Author#1]` here. Load it while the session is still open: fetch it in the query, `from Book b left join fetch b.author`, or call `Hibernate.initialize(book.getAuthor())`.

The word `left` matters when the association can be empty: plain `join fetch` left out our book without an author. The word `fetch` matters always, since `join b.author` on its own gave us the same error. If you hit a lazy list instead, it has other words for it: `Cannot lazily initialize collection of role ... (no session)`.

The author is lazy, so `book.getAuthor()` hands you a stand-in that knows only the id. The name comes from the database on the first call that needs it, and by then the session is closed. Changing the mapping to eager would load the author with every book everywhere. Fetching in the query pulls it in only where you need it.
