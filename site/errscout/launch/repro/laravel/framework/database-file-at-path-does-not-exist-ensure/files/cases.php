<?php
// Each case writes its own .env in app/ and starts PHP again, so nothing is remembered between them.
require __DIR__.'/app/vendor/autoload.php';
$on = 'Laravel '.Illuminate\Foundation\Application::VERSION;
$app = __DIR__.'/app';
$try = function (string $call, ?string $value, string $folder = '') use ($app, $on) {
    file_put_contents("$app/.env", "APP_ENV=local\nDB_CONNECTION=sqlite\n".($value === null ? '' : "DB_DATABASE=$value\n"));
    $out = trim(shell_exec("cd $app/$folder && php ".__DIR__.'/query.php 2>&1'));
    echo json_encode(['on' => $on, 'call' => $call, 'result' => $out], JSON_UNESCAPED_SLASHES), "\n";
};
$try('no DB_DATABASE line', null);
$try('DB_DATABASE=laravel', 'laravel');
$try('DB_DATABASE= with nothing after it', '');
$try("DB_DATABASE=$app/database/database.sqlite", "$app/database/database.sqlite");
$try('DB_DATABASE=database/database.sqlite, run in the project folder', 'database/database.sqlite');
$try('DB_DATABASE=database/database.sqlite, run in public/ as a web server does', 'database/database.sqlite', 'public');
$try('DB_DATABASE=database.sqlite', 'database.sqlite');
$try('DB_DATABASE=:memory:', ':memory:');
$try("DB_DATABASE=$app/database, a folder", "$app/database");
rename("$app/database/database.sqlite", "$app/database/moved");
$try('no DB_DATABASE line, and database/database.sqlite is gone', null);
foreach (['migrate --no-interaction', 'migrate --force'] as $c) {
    $out = trim(preg_replace('/\s+/', ' ', shell_exec("cd $app && php artisan $c --no-ansi 2>&1")));
    $made = is_file("$app/database/database.sqlite");
    echo json_encode(['on' => $on, 'call' => "the file is gone, php artisan $c", 'result' => ($made ? 'creates the file and migrates' : (strstr($out, ' (Connection', true) ?: $out))], JSON_UNESCAPED_SLASHES), "\n";
    if ($made) unlink("$app/database/database.sqlite");
}
rename("$app/database/moved", "$app/database/database.sqlite");
