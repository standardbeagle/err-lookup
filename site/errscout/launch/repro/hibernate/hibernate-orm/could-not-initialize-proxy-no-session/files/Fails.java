public class Fails {
    public static void main(String[] args) {
        try (var factory = Library.open()) {
            Library.Book book = factory.fromSession(session -> session
                .createQuery("from Book", Library.Book.class)
                .getSingleResult());
            // The session is closed here.
            System.out.println(book.getAuthor().getName());
        }
    }
}
