<?php
// Shared by every script in api/. Not reachable on its own (see .htaccess), and does nothing if it is.
declare(strict_types=1);

const ROOT  = __DIR__ . '/..';
const PARTS = ['head', 'body', 'legs'];
// A part left without a word gets one of these at random. The same lists are in js/store.js
const WORDS = [
    'head' => ['דלעת', 'קומקום', 'אגוז', 'פעמון', 'ענן', 'כפתור', 'תפוח', 'מנורה', 'כובע', 'שעון'],
    'body' => ['חבית', 'פסנתר', 'כרית', 'מזוודה', 'צנצנת', 'סיר', 'אוהל', 'אגרטל', 'בקבוק', 'שק'],
    'legs' => ['מגף', 'גלגל', 'שורש', 'מקל', 'סנפיר', 'קביים', 'נוצה', 'עקב', 'חוט', 'צפרדע'],
];
const PENDING = 0, SHOWN = 1, HIDDEN = 2;

ini_set('display_errors', PHP_SAPI === 'cli' ? '1' : '0');
umask(0002);   // the SSH user and PHP may be two users in the same group: both must be able to write

function cfg(string $key): mixed {
    static $c = null;
    $c ??= require __DIR__ . '/config.php';
    return $c[$key];
}

/* ---------- Answers ---------- */
function answer(array $data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, private');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function refuse(int $status, string $why): never { answer(['error' => $why], $status); }

// Any unexpected failure: the details go to the server's log, never to the visitor
function guard(): void {
    set_exception_handler(function (Throwable $e) {
        error_log('dimyon: ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine());
        if (!headers_sent()) refuse(500, 'server');
    });
}
function only(string $method): void {
    if ($_SERVER['REQUEST_METHOD'] !== $method) { header("Allow: $method"); refuse(405, 'method'); }
}
// Browsers say where a request came from; other sites' pages may not post here
function same_site(): void {
    $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? null;
    if ($site !== null && $site !== 'same-origin') refuse(403, 'origin');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    if ($origin !== null) {
        $host = preg_replace('~^https?://~', '', $origin);
        if (strcasecmp($host, $_SERVER['HTTP_HOST'] ?? '') !== 0) refuse(403, 'origin');
    }
    if ($site === null && $origin === null) refuse(403, 'origin');
}

/* ---------- Folders ---------- */
function make_dir(string $dir): string {
    if (!is_dir($dir)) { @mkdir($dir, 0775, true); @chmod($dir, 02775); }
    if (!is_dir($dir)) throw new RuntimeException("cannot create $dir");
    return $dir;
}
function data_dir(): string {
    static $dir = null;
    if ($dir) return $dir;
    $dir = cfg('data_dir');
    if (!$dir) {
        $up = realpath(ROOT);
        for ($i = 0; $i < 4 && !$dir; $i++) {
            $up = dirname($up);
            if (@is_dir("$up/private_html")) $dir = "$up/private_html/dimyon";
        }
    }
    if (!$dir) {
        $dir = realpath(ROOT) . '/data';
        make_dir($dir);
        if (!is_file("$dir/.htaccess")) file_put_contents("$dir/.htaccess", "Require all denied\n");
    }
    make_dir("$dir/held");   // drawings nobody may see: hidden, or waiting for approval
    return $dir;
}
function uploads_dir(): string {
    $dir = realpath(ROOT) . '/uploads';
    if (!is_file("$dir/.htaccess")) {
        make_dir($dir);
        file_put_contents("$dir/.htaccess", <<<'H'
        # Only pictures, never scripts
        Options -Indexes -ExecCGI
        <FilesMatch "(?i)^(?!.*\.(webp|png)$)">
          Require all denied
        </FilesMatch>
        <IfModule mod_headers.c>
          Header set X-Content-Type-Options nosniff
          Header set Cache-Control "public, max-age=86400"
        </IfModule>

        H);
    }
    return $dir;
}
function secret(): string {
    static $s = null;
    if ($s) return $s;
    $file = data_dir() . '/secret';
    if (!is_file($file)) {
        // 'x' fails if another request got here first, and then we read theirs
        if ($h = @fopen($file, 'x')) { fwrite($h, bin2hex(random_bytes(32))); fclose($h); @chmod($file, 0660); }
    }
    for ($i = 0; $i < 20 && strlen($s = trim((string) @file_get_contents($file))) !== 64; $i++) usleep(20000);
    if (strlen($s) !== 64) throw new RuntimeException('cannot read the secret key');
    return $s;
}

/* ---------- Database ---------- */
function db(): PDO {
    static $db = null;
    if ($db) return $db;
    $file = data_dir() . '/dimyon.sqlite';
    $new = !is_file($file);
    $pdo = new PDO("sqlite:$file", null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 8,
    ]);
    if ($new) @chmod($file, 0664);
    $pdo->exec('PRAGMA journal_mode = WAL');
    $pdo->exec('PRAGMA synchronous = NORMAL');
    $db = $pdo;
    require_once __DIR__ . '/migrations.php';
    migrate($db);
    return $db;
}
function q(string $sql, array $args = []): PDOStatement {
    $s = db()->prepare($sql); $s->execute($args); return $s;
}
// Everything inside happens, or nothing does. IMMEDIATE: takes the write lock up front, so two saves queue politely
function together(callable $do): mixed {
    db()->exec('BEGIN IMMEDIATE');
    try { $r = $do(); db()->exec('COMMIT'); return $r; }
    catch (Throwable $e) { try { db()->exec('ROLLBACK'); } catch (Throwable) {} throw $e; }
}
function setting(string $key, ?string $value = null): string {
    if ($value !== null) q('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [$key, $value]);
    return (string) (q('SELECT value FROM settings WHERE key = ?', [$key])->fetchColumn() ?: '0');
}

/* ---------- Who is asking ---------- */
function ip(): string {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    // Cloudways puts nginx in front of Apache. Only then is the forwarded address believed, and only its last
    // entry, the one our own proxy wrote: the earlier ones can be invented by the visitor.
    $inside = fn($a) => !filter_var($a, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
    if ($inside($ip)) {
        foreach (array_reverse(array_map('trim', explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''))) as $a)
            if (filter_var($a, FILTER_VALIDATE_IP) && !$inside($a)) { $ip = $a; break; }
    }
    // An IPv6 home gets billions of addresses: count its first half
    $raw = @inet_pton($ip);
    return $raw !== false && strlen($raw) === 16 ? bin2hex(substr($raw, 0, 8)) : $ip;
}
// Addresses are never written down, only a keyed fingerprint, and that is erased after a day (see forget())
function print_of(string $what): string { return substr(hash_hmac('sha256', $what, secret()), 0, 24); }

function forget(): void {
    $day = time() - 86400;
    q('DELETE FROM hits WHERE at < ?', [$day]);
    q('UPDATE parts SET network = NULL, browser = NULL WHERE at < ? AND network IS NOT NULL', [$day]);
}
// True if this would be one too many. Counting and adding are separate: a refused request does not count
function too_many(string $key, array $limits): bool {
    foreach ($limits as [$n, $seconds])
        if ((int) q('SELECT COUNT(*) FROM hits WHERE key = ? AND at > ?', [$key, time() - $seconds])->fetchColumn() >= $n) return true;
    return false;
}
function hit(string $key): void { q('INSERT INTO hits VALUES (?, ?)', [$key, time()]); }

/* ---------- The pass ---------- */
// Signed, so nothing has to be stored until a drawing arrives. Its id becomes the drawing's id, so it works once.
function new_pass(): array {
    $id = bin2hex(random_bytes(12)); $at = time();
    return ['id' => $id, 'pass' => "$id.$at." . hash_hmac('sha256', "pass.$id.$at", secret())];
}
function check_pass(string $pass): string {
    if (!preg_match('/^([a-f0-9]{24})\.(\d{10})\.([a-f0-9]{64})$/D', $pass, $m)) refuse(403, 'pass');
    if (!hash_equals(hash_hmac('sha256', "pass.$m[1].$m[2]", secret()), $m[3])) refuse(403, 'pass');
    $age = time() - (int) $m[2];
    if ($age > cfg('pass_max_age')) refuse(403, 'pass');
    if ($age < cfg('pass_min_age')) refuse(403, 'early');
    return $m[1];
}

/* ---------- Parts ---------- */
function part_out(array $p): array {
    return ['id' => $p['id'], 'part' => $p['part'], 'word' => $p['word'], 'src' => 'uploads/' . $p['file']];
}
function random_part(string $part, ?string $not = null): ?array {
    return q('SELECT * FROM parts WHERE part = ? AND status = 1 AND id IS NOT ? ORDER BY RANDOM() LIMIT 1', [$part, $not])->fetch() ?: null;
}
// Shown pictures sit in uploads/, the rest in the private folder: hiding a drawing also kills its direct address
function file_of(array $p): string {
    return ((int) $p['status'] === SHOWN ? uploads_dir() : data_dir() . '/held') . '/' . $p['file'];
}
function set_status(array $p, int $to): void {
    if ((int) $p['status'] === $to) return;
    $from = file_of($p); $dest = file_of(['status' => $to] + $p);
    if ($from !== $dest && is_file($from) && !rename($from, $dest)) throw new RuntimeException('cannot move a drawing');
    q('UPDATE parts SET status = ? WHERE id = ?', [$to, $p['id']]);
}

/* ---------- Words ---------- */
function plain(string $w): string {      // for comparing only: no vowel marks, no final letters, no punctuation
    $w = mb_strtolower(class_exists('Normalizer') ? (Normalizer::normalize($w, Normalizer::FORM_KD) ?: $w) : $w);
    $w = preg_replace('/[^\p{L}\p{N}]/u', '', $w);
    return strtr($w, ['ך' => 'כ', 'ם' => 'מ', 'ן' => 'נ', 'ף' => 'פ', 'ץ' => 'צ']);
}
function random_word(string $part): string { return WORDS[$part][array_rand(WORDS[$part])]; }
function clean_word(string $w, string $part): string {
    if (!mb_check_encoding($w, 'UTF-8')) return random_word($part);
    // letters, digits and simple punctuation; no emoji, control or direction-changing characters
    $w = preg_split('/\s+/u', trim($w))[0] ?? '';
    $w = preg_replace('/[^\p{L}\p{M}\p{N}\'"׳״.!?_-]/u', '', $w);
    $w = preg_replace('/(\p{M}{2})\p{M}+/u', '$1', $w);          // no towers of accents
    $w = mb_substr($w, 0, cfg('max_word'));
    $p = plain($w);
    if ($p === '') return random_word($part);
    foreach (file(__DIR__ . '/blocked-words.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        if ($line[0] === '#') continue;
        $bad = plain($line);
        if ($bad !== '' && ($line[0] === '*' ? str_contains($p, $bad) : $p === $bad)) return random_word($part);
    }
    return $w;
}

/* ---------- Pictures ---------- */
// Never keeps the file that was sent: reads its pixels and writes a new picture from them, in greys.
function redraw(string $path): string {
    $size = @getimagesize($path);
    if (!$size || $size[2] !== IMAGETYPE_PNG) refuse(415, 'image');
    [$w, $h] = $size;
    // checked before decoding, so a tiny file cannot unfold into a giant picture
    if ($w < 1 || $h < 1 || $w > cfg('max_width') || $h > cfg('max_height')) refuse(413, 'size');
    $im = @imagecreatefrompng($path);
    if (!$im) refuse(415, 'image');
    imagepalettetotruecolor($im);
    imagealphablending($im, false); imagesavealpha($im, true);
    imagefilter($im, IMG_FILTER_GRAYSCALE);
    $ink = false;
    for ($y = 0; $y < $h && !$ink; $y++) for ($x = 0; $x < $w; $x++)
        if (((imagecolorat($im, $x, $y) >> 24) & 127) < 107) { $ink = true; break; }
    if (!$ink) refuse(422, 'empty');
    ob_start();
    $ok = picture_type() === 'webp' ? imagewebp($im, null, 88) : imagepng($im, null, 9);
    $out = ob_get_clean();
    if (!$ok || !$out) throw new RuntimeException('cannot write the picture');
    return $out;
}
function picture_type(): string { return function_exists('imagewebp') ? 'webp' : 'png'; }
