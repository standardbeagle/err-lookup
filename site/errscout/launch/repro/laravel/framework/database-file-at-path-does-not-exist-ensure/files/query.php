<?php
// Starts the Laravel app in app/, runs one query and prints what came back.
require __DIR__.'/app/vendor/autoload.php';
$app = require __DIR__.'/app/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
try {
    DB::select('select 1');
    echo 'connects to ', DB::selectOne('pragma database_list')->file ?: 'a database in memory';
} catch (Throwable $e) {
    echo class_basename($e->getPrevious() ?? $e), ': ', ($e->getPrevious() ?? $e)->getMessage();
}
