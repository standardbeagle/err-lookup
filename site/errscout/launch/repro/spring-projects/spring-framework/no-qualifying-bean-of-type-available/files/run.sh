# Compiles one of the two App classes together with Mailer, then runs it.
rm -rf src out
mkdir -p src/com/example/app src/com/example/mail
cp "$1" src/com/example/app/App.java
cp Mailer.java src/com/example/mail/
javac -cp 'lib/*' -d out src/com/example/app/App.java src/com/example/mail/Mailer.java && java -cp 'out:lib/*' com.example.app.App
