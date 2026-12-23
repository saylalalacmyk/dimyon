<?php
// Is this server ready? deploy.sh asks after every upload. Says what is missing, never where anything is.
require __DIR__ . '/lib.php';
guard(); only('GET');
$bad = [];
if (PHP_VERSION_ID < 80100) $bad[] = 'PHP 8.1 or newer is needed';
foreach (['gd', 'pdo_sqlite', 'mbstring'] as $x) if (!extension_loaded($x)) $bad[] = "the PHP extension $x is missing";
if (!$bad || extension_loaded('pdo_sqlite')) {
    try { together(fn() => setting('checked', (string) time())); } catch (Throwable $e) { error_log('dimyon: ' . $e->getMessage()); $bad[] = 'PHP cannot write the database'; }
    try { if (!is_writable(uploads_dir())) $bad[] = 'PHP cannot write to uploads/'; if (!is_writable(data_dir() . '/held')) $bad[] = 'PHP cannot write to the private folder'; }
    catch (Throwable) { $bad[] = 'PHP cannot create its folders'; }
}
$notes = [];
$bytes = function (string $v): int { $n = (int) $v; return match (strtolower(substr($v, -1))) { 'g' => $n << 30, 'm' => $n << 20, 'k' => $n << 10, default => $n }; };
foreach (['upload_max_filesize', 'post_max_size'] as $k) if (($b = $bytes(ini_get($k))) && $b < cfg('max_upload')) $notes[] = "$k is only " . ini_get($k) . ', large photos will be refused';
if (!function_exists('imagewebp')) $notes[] = 'no WebP support: drawings are kept as larger PNG files';
try { if (!is_file(data_dir() . '/password')) $notes[] = 'no admin password yet'; if (str_starts_with(data_dir(), realpath(ROOT) . '/')) $notes[] = 'the database is inside the web folder (fine on your own computer, not on a server)'; } catch (Throwable) {}
answer(['ok' => !$bad, 'problems' => $bad, 'notes' => $notes], $bad ? 500 : 200);
