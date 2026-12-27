FIX TERMS: join fetch

THE FIX IN WORDS:
Load what you need while the session is open. In the query: from Book b join fetch b.author. Or call Hibernate.initialize(book.getAuthor()) before the session closes.

CAUSE:
cause: author is lazy, so book.getAuthor() hands you a stand-in that knows only the id. the name comes from the database on the first call that needs it, and by then the session is closed
changing the mapping to eager would load the author with every book everywhere. fetching in the query does it only where you need it

STORIES:
- join b.author without the word fetch doesn't help, same error
- calling getAuthor() while the session is open isn't enough. it gives you the stand-in and loads nothing. getName() on it does load
- getAuthor().getId() works after the session is closed, the stand-in has the id. and it is never null, so a null check tells you nothing
- a lazy list has other words for it: Cannot lazily initialize collection of role ... (no session)
- getReference gives the stand-in too, find gives the real thing
