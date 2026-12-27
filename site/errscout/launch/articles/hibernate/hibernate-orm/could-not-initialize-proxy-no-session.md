Look at where you read the author in your code, and load what you need while the session is still open. In the query, change it to `from Book b join fetch b.author`, or call `Hibernate.initialize(book.getAuthor())` before the session closes.

When we tried `join b.author` without the word `fetch`, it didn't help, and we got the same error: `Could not initialize proxy [Library$Author#1] - no session`. If you hit a lazy list instead, it has other words for it: `Cannot lazily initialize collection of role ... (no session)`.

The author is lazy, so `book.getAuthor()` hands you a stand-in that knows only the id. The name comes from the database on the first call that needs it, and by then the session is closed. Changing the mapping to eager would load the author with every book everywhere. Fetching in the query pulls it in only where you need it.
