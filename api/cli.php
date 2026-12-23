<?php
// From a terminal only:
//   php api/cli.php migrate     back up the database, then bring it up to date
//   php api/cli.php password    set the admin password (read from the keyboard or from a pipe)
require __DIR__ . '/lib.php';
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

switch ($argv[1] ?? '') {
case 'migrate':
    $file = data_dir() . '/dimyon.sqlite';
    if (is_file($file)) {
        $dir = make_dir(data_dir() . '/backups');
        $to = $dir . '/' . date('Y-m-d-His') . '-' . bin2hex(random_bytes(2)) . '.sqlite';
        (new PDO("sqlite:$file", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 8]))->exec('VACUUM INTO ' . "'" . str_replace("'", "''", $to) . "'");
        foreach (array_slice(array_reverse(glob("$dir/*.sqlite")), 10) as $old) unlink($old);   // the last ten are kept
        echo "Backup made.\n";
    }
    db(); secret(); uploads_dir();
    echo 'Database ready, version ' . db()->query('PRAGMA user_version')->fetchColumn() . ', ' . q('SELECT COUNT(*) FROM parts')->fetchColumn() . " parts.\n";
    break;
case 'password':
    if (stream_isatty(STDIN)) echo 'New admin password (10 characters or more): ';
    $p = rtrim((string) fgets(STDIN), "\r\n");
    if (mb_strlen($p) < 10) { fwrite(STDERR, "Too short: 10 characters or more.\n"); exit(1); }
    $f = data_dir() . '/password';
    if (file_put_contents($f, password_hash($p, PASSWORD_DEFAULT)) === false) { fwrite(STDERR, "Cannot write the password.\n"); exit(1); }
    @chmod($f, 0660);
    echo "Password set.\n";
    break;
case 'where':          // for deploy.sh pull
    echo data_dir(), "\n";
    break;
default:
    echo "php api/cli.php migrate | password\n"; exit(1);
}
