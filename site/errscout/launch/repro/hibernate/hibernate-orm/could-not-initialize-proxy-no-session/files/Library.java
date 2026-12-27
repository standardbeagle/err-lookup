import jakarta.persistence.*;
import java.util.*;
import java.util.logging.LogManager;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;

public class Library {
    @Entity(name = "Author") public static class Author {
        @Id public Long id;
        String name;
        @OneToMany(mappedBy = "author") List<Book> books = new ArrayList<>();
        public Long getId() { return id; }
        public String getName() { return name; }
        public List<Book> getBooks() { return books; }
    }
    @Entity(name = "Book") public static class Book {
        @Id public Long id;
        String title;
        @ManyToOne(fetch = FetchType.LAZY) Author author;
        public Author getAuthor() { return author; }
    }
    /** An in-memory database with one author and one book. */
    static SessionFactory open() {
        LogManager.getLogManager().reset(); // Hibernate's start-up lines
        SessionFactory factory = new Configuration().addAnnotatedClass(Author.class).addAnnotatedClass(Book.class)
            .setProperty("hibernate.connection.url", "jdbc:h2:mem:demo")
            .setProperty("hibernate.hbm2ddl.auto", "create-drop").buildSessionFactory();
        factory.inTransaction(session -> {
            Author ada = new Author(); ada.id = 1L; ada.name = "Ada";
            Book book = new Book(); book.id = 1L; book.title = "Notes"; book.author = ada;
            session.persist(ada);
            session.persist(book);
        });
        return factory;
    }
}
