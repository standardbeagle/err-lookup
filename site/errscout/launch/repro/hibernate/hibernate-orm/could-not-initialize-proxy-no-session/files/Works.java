public class Works {
    public static void main(String[] args) {
        try (var factory = Library.open()) {
            Library.Book book = factory.fromSession(session -> session
                .createQuery("from Book b left join fetch b.author", Library.Book.class)
                .getSingleResult());
            // The session is closed here.
            System.out.println(book.getAuthor().getName());
        }
    }
}
