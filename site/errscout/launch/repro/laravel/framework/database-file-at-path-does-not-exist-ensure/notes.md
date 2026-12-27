FIX TERMS: DB_DATABASE

THE FIX IN WORDS:
Look at the path in the brackets. If it's a database name such as laravel, DB_DATABASE is left over from MySQL: take the line out of .env and Laravel uses database/database.sqlite. If the path is right and the file isn't there, create it with php artisan migrate --force, or make an empty file and run php artisan migrate.

CAUSE:
cause: with DB_CONNECTION=sqlite, DB_DATABASE is the path of a file, not the name of a database. laravel looks for a file called laravel and doesn't find one
migrate --force makes an empty database, so if there was data in the old file, find that file first

STORIES:
- the message says to use an absolute path, but database/database.sqlite works too, from the project folder and from public/. Laravel 13 tries a path from the current folder and then from the project folder
- database.sqlite with no folder in front fails, because the file is in database/
- DB_DATABASE= with nothing after the equals sign isn't the same as no line. it gives "unable to open database file"
- a folder in place of a file also gives "unable to open database file"
- php artisan migrate --no-interaction does not create the file and stops with this same error. --force does create it, which matters in a deploy script
