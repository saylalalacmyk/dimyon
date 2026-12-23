<?php
// One finished drawing. The cheap checks come first, the expensive ones (decoding the picture) last.
require __DIR__ . '/lib.php';
guard(); only('POST'); same_site();

if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > cfg('max_upload') + 20000) refuse(413, 'size');
$text = fn(string $k) => is_string($_POST[$k] ?? null) ? $_POST[$k] : '';
$part = $text('part');
if (!in_array($part, PARTS, true)) refuse(400, 'part');
$id = check_pass($text('pass'));

// The same drawing again, because the first answer got lost on the way: fine, nothing to do
if (q('SELECT 1 FROM creatures WHERE id = ?', [$id])->fetchColumn()) answer(['id' => $id, 'again' => true]);
if (setting('paused') === '1') refuse(503, 'paused');

forget();
$network = 'n:' . print_of(ip());
$browser = 'b:' . print_of(substr($text('browser'), 0, 64) . '|' . ($_SERVER['HTTP_USER_AGENT'] ?? ''));
$crowded = fn() => too_many($browser, cfg('per_browser')) || too_many($network, cfg('per_network')) || too_many('site', cfg('whole_site'));
if ($crowded()) { header('Retry-After: 60'); refuse(429, 'slow'); }
if (too_many("t:$network", cfg('tries'))) refuse(429, 'slow');
hit("t:$network");
$sum = q('SELECT COUNT(*) n, COALESCE(SUM(bytes), 0) b FROM parts')->fetch();
if ($sum['n'] >= cfg('max_parts') || $sum['b'] >= cfg('max_bytes')) refuse(507, 'full');

$f = $_FILES['image'] ?? null;
if (!is_array($f) || !is_int($f['error'] ?? null)) refuse(400, 'image');
if (in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $f['size'] > cfg('max_upload')) refuse(413, 'size');
if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) refuse(400, 'image');
$picture = redraw($f['tmp_name']);
$hash = hash('sha256', $picture);
$word = clean_word($text('word'), $part);
$status = setting('approve') === '1' ? PENDING : SHOWN;

$row = ['id' => $id, 'part' => $part, 'word' => $word, 'file' => bin2hex(random_bytes(16)) . '.' . picture_type(), 'status' => $status];
$path = file_of($row);
if (file_put_contents($path, $picture) !== strlen($picture)) { @unlink($path); throw new RuntimeException('cannot save a drawing'); }

try {
    $why = together(function () use ($row, $hash, $picture, $network, $browser, $crowded, $text, $part) {
        if (q('SELECT 1 FROM creatures WHERE id = ?', [$row['id']])->fetchColumn()) return 'again';
        if ($crowded()) return 'slow';       // counted again under the lock, so a burst cannot slip through together
        if (q('SELECT 1 FROM parts WHERE hash = ?', [$hash])->fetchColumn()) return 'twice';
        q('INSERT INTO parts (id, part, word, file, hash, bytes, status, at, network, browser) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$row['id'], $part, $row['word'], $row['file'], $hash, strlen($picture), $row['status'], time(), $network, $browser]);
        // the two parts it was joined to on the visitor's screen, if they are really there; otherwise others
        $ids = [];
        foreach (PARTS as $p) {
            if ($p === $part) { $ids[] = $row['id']; continue; }
            $ids[] = q('SELECT id FROM parts WHERE id = ? AND part = ? AND status = 1', [$text($p), $p])->fetchColumn() ?: (random_part($p)['id'] ?? null);
        }
        q('INSERT INTO creatures (id, at, head, body, legs) VALUES (?, ?, ?, ?, ?)', [$row['id'], time(), ...$ids]);
        foreach ([$network, $browser, 'site'] as $k) hit($k);
        return null;
    });
} catch (Throwable $e) { @unlink($path); throw $e; }

if ($why) @unlink($path);
if ($why === 'again') answer(['id' => $id, 'again' => true]);
if ($why === 'slow') { header('Retry-After: 60'); refuse(429, 'slow'); }
if ($why === 'twice') refuse(409, 'twice');
answer(['id' => $id, 'word' => $word, 'pending' => $status === PENDING], 201);
