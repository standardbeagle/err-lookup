import java.util.function.Function;
import org.hibernate.*;

public class Cases {
    static SessionFactory factory;
    /** Loads in one session, uses the result after it is closed. */
    static <T> void show(String call, Function<Session, T> load, Function<T, Object> use) {
        String result;
        try {
            T loaded = factory.fromSession(load);
            result = "gives " + use.apply(loaded);
        } catch (Exception e) {
            result = e.getClass().getSimpleName() + ": " + e.getMessage();
        }
        System.out.printf("{\"on\":\"Hibernate %s\",\"call\":\"%s\",\"result\":\"%s\"}%n", Version.getVersionString(), call, result.replace("\"", "\\\""));
    }
    static Library.Book find(Session s) { return s.find(Library.Book.class, 1L); }
    public static void main(String[] args) {
        factory = Library.open();
        show("book.getAuthor().getName() after the session closed", Cases::find, b -> b.getAuthor().getName());
        show("book.getAuthor().getId()", Cases::find, b -> b.getAuthor().getId());
        show("book.getAuthor() == null", Cases::find, b -> b.getAuthor() == null);
        show("getName() while the session is open", s -> find(s).getAuthor().getName(), n -> n);
        show("getAuthor() called while open, getName() after", s -> { var b = find(s); b.getAuthor(); return b; }, b -> b.getAuthor().getName());
        show("Hibernate.initialize(book.getAuthor()) while open", s -> { var b = find(s); Hibernate.initialize(b.getAuthor()); return b; }, b -> b.getAuthor().getName());
        show("join fetch b.author", s -> s.createQuery("from Book b join fetch b.author", Library.Book.class).getSingleResult(), b -> b.getAuthor().getName());
        show("join b.author, without fetch", s -> s.createQuery("select b from Book b join b.author", Library.Book.class).getSingleResult(), b -> b.getAuthor().getName());
        show("getReference(Author.class, 1), then getName()", s -> s.getReference(Library.Author.class, 1L), a -> a.getName());
        show("find(Author.class, 1), then getName()", s -> s.find(Library.Author.class, 1L), a -> a.getName());
        show("author.getBooks().size(), a lazy list", s -> s.find(Library.Author.class, 1L), a -> a.getBooks().size());
        factory.inTransaction(s -> { var b = new Library.Book(); b.id = 2L; b.title = "No author"; s.persist(b); });
        for (String join : new String[] {"join fetch", "left join fetch"})
            show(join + " b.author, for a book without an author", s -> s.createQuery("from Book b " + join + " b.author where b.id = 2", Library.Book.class).getResultList().size(), n -> n + " books");
        factory.close();
    }
}
