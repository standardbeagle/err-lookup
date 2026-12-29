Load what you need while the session is still open. You can fetch it in the query, `from Book b left join fetch b.author`, or call `Hibernate.initialize(book.getAuthor())`. The message tells you which entity to look for and its id, and ours says `[Library$Author#1]`. In a Spring app, putting `@Transactional` on the method that reads the author should keep the session open, but we haven't run that one.

The author is lazy, so `book.getAuthor()` gives you a stand-in that only knows the id. It goes to the database for the name the first time you ask for it, and by then the session is closed. You could make the mapping eager, but then every book drags its author along everywhere. If you fetch it in the query, you only pay for it where you need it.

Mind the wording of that query. If a book might not have an author, you need the `left`, because a plain `join fetch` left ours out of the results. And you always need the `fetch`, because `join b.author` on its own gave us the same error.

If it's a lazy list you tripped over, you'll see different words: `Cannot lazily initialize collection of role ... (no session)`.
