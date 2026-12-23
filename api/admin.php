<?php
// The moderation page: hide and restore drawings, approve, pause.
require __DIR__ . '/lib.php';
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$secure = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_name('dimyon_admin');
session_set_cookie_params(['lifetime' => 0, 'path' => dirname($_SERVER['SCRIPT_NAME']) ?: '/', 'httponly' => true, 'samesite' => 'Strict', 'secure' => $secure]);
ini_set('session.use_strict_mode', '1');
session_start();
$nonce = base64_encode(random_bytes(12));
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'nonce-$nonce'; script-src 'nonce-$nonce'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");

$_SESSION['csrf'] ??= bin2hex(random_bytes(16));
$file = data_dir() . '/password';
$hash = is_file($file) ? trim((string) file_get_contents($file)) : '';
// Changing the password signs everyone out
$in = $hash !== '' && hash_equals(hash('sha256', $hash), $_SESSION['in'] ?? '') && time() - ($_SESSION['seen'] ?? 0) < 12 * 3600;
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
$text = fn(string $k) => is_string($_POST[$k] ?? null) ? $_POST[$k] : '';
$back = function (): never { header('Location: ' . basename(__FILE__) . '?' . http_build_query(array_filter(['show' => $_GET['show'] ?? null, 'group' => $_GET['group'] ?? null, 'page' => $_GET['page'] ?? null], 'is_string')), true, 303); exit; };
$error = '';
if ($post && !hash_equals($_SESSION['csrf'], $text('csrf'))) { $post = false; $error = 'הדף התיישן, נסו שוב.'; }

if (!$in && $post && $text('do') === 'login' && $hash !== '') {
    $key = 'login:' . print_of(ip());
    if (too_many($key, cfg('admin_logins'))) $error = 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.';
    elseif (password_verify($text('password'), $hash)) {
        session_regenerate_id(true);
        $_SESSION['in'] = hash('sha256', $hash); $_SESSION['seen'] = time();
        $back();
    } else { hit($key); usleep(400000); $error = 'סיסמה שגויה.'; }
}

if ($in) {
    $_SESSION['seen'] = time();
    // Drawings that are hidden or waiting are not on the web; they are shown through here
    if (isset($_GET['image']) && is_string($_GET['image'])) {
        $p = q('SELECT * FROM parts WHERE id = ?', [$_GET['image']])->fetch();
        if (!$p || !is_file(file_of($p))) { http_response_code(404); exit; }
        header('Content-Type: image/' . pathinfo($p['file'], PATHINFO_EXTENSION));
        header('Cache-Control: private, max-age=600');
        readfile(file_of($p)); exit;
    }
    if ($post) {
        $id = $text('id');
        $one = fn() => q('SELECT * FROM parts WHERE id = ?', [$id])->fetchAll();
        switch ($text('do')) {
            case 'logout': $_SESSION = []; session_destroy(); $back();
            case 'hide': foreach ($one() as $p) set_status($p, HIDDEN); break;
            case 'restore': foreach ($one() as $p) set_status($p, SHOWN); break;
            case 'hide_browser': case 'hide_network':
                $col = $text('do') === 'hide_browser' ? 'browser' : 'network';
                foreach ($one() as $p) if ($p[$col]) foreach (q("SELECT * FROM parts WHERE $col = ? AND status != 2", [$p[$col]])->fetchAll() as $x) set_status($x, HIDDEN);
                break;
            case 'approve_all': foreach (q('SELECT * FROM parts WHERE status = 0 AND at <= ?', [(int) $text('until')])->fetchAll() as $p) set_status($p, SHOWN); break;
            case 'paused': setting('paused', $text('to') === '1' ? '1' : '0'); break;
            case 'approve': setting('approve', $text('to') === '1' ? '1' : '0'); break;
        }
        $back();
    }
    forget();
    $tabs = ['shown' => ['באתר', SHOWN], 'pending' => ['ממתינים', PENDING], 'hidden' => ['מוסתרים', HIDDEN]];
    $show = is_string($_GET['show'] ?? null) && isset($tabs[$_GET['show']]) ? $_GET['show'] : 'shown';
    // One browser's or one network's drawings, whatever their status: reached by clicking a tag
    $group = is_string($_GET['group'] ?? null) && preg_match('/^[bn]:[a-f0-9]{24}$/D', $_GET['group']) ? $_GET['group'] : '';
    if ($group) $show = 'group';
    $here = $group ? 'group=' . $group : "show=$show";
    $page = max(1, (int) (is_string($_GET['page'] ?? null) ? $_GET['page'] : 1)); $per = 60;
    $count = []; foreach (q('SELECT status, COUNT(*) n FROM parts GROUP BY status') as $r) $count[$r['status']] = $r['n'];
    $list = q('SELECT p.*, (SELECT COUNT(*) FROM parts b WHERE b.browser = p.browser AND b.status != 2) by_browser,
        (SELECT COUNT(*) FROM parts n WHERE n.network = p.network AND n.status != 2) by_network,
        (SELECT COUNT(*) FROM parts b WHERE b.browser = p.browser) all_browser,
        (SELECT COUNT(*) FROM parts n WHERE n.network = p.network) all_network
        FROM parts p WHERE ' . ($group ? ($group[0] === 'b' ? 'browser' : 'network') : 'status') . ' = ? ORDER BY at DESC, id LIMIT ? OFFSET ?', [$group ?: $tabs[$show][1], $per, ($page - 1) * $per])->fetchAll();
    // A group's short name and colour both come from its fingerprint, so they stay the same on every visit
    $code = fn(string $g) => strtoupper(substr($g, 2, 3));
    $name = fn(string $g) => ($g[0] === 'b' ? 'דפדפן' : 'רשת') . ' <bdi dir="ltr">' . $code($g) . '</bdi>';
    $tag = fn(string $g) => '<a class="tag ' . ($g[0] === 'b' ? 'browser' : 'network') . ' g' . $code($g) . '" href="?group=' . $h($g) . '">' . $name($g) . '</a>';
    $colours = [];
    foreach ($list as $p) foreach ([$p['browser'], $p['network']] as $g) if ($g) $colours[$code($g)] = hexdec($code($g)) * 137 % 360;
    $paused = setting('paused') === '1'; $approve = setting('approve') === '1';
}
$names = ['head' => 'ראש', 'body' => 'גוף', 'legs' => 'רגליים'];
$button = fn(string $do, string $label, array $more = [], string $class = '', string $ask = '') =>
    '<form method="post"><input type="hidden" name="csrf" value="' . $h($_SESSION['csrf']) . '"><input type="hidden" name="do" value="' . $h($do) . '">'
    . implode('', array_map(fn($k, $v) => '<input type="hidden" name="' . $h($k) . '" value="' . $h($v) . '">', array_keys($more), $more))
    . '<button class="' . $class . '"' . ($ask ? ' data-ask="' . $h($ask) . '"' : '') . '>' . $h($label) . '</button></form>';
?>
<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>דמיון – ניהול ציורים</title>
<style nonce="<?= $nonce ?>">
*{box-sizing:border-box}
body{margin:0;font:16px/1.4 system-ui,sans-serif;background:#e9e9e9;color:#111}
header{position:sticky;top:0;z-index:1;background:#0d0d0d;color:#e9e9e9;padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center}
h1{font-size:18px;margin:0}
header a{color:inherit;padding:8px 2px;text-decoration:none}
header a[aria-current]{border-bottom:2px solid}
.end{margin-inline-start:auto;display:flex;flex-wrap:wrap;gap:8px}
form{display:inline;margin:0}
button{font:inherit;min-height:40px;padding:6px 12px;border:1px solid #111;background:#e9e9e9;color:#111;cursor:pointer}
button:hover{background:#fff}
button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #6a8cff;outline-offset:2px}
.strong{background:#111;color:#fff}.strong:hover{background:#444}
.on{background:#ffd84d}
.note{margin:0;padding:10px 16px;background:#ffd84d}
main{padding:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}
article{background:#d9d9d9;border:1px solid #111;padding:10px;display:flex;flex-direction:column;gap:8px}
article img{width:100%;height:220px;object-fit:contain}
article p{margin:0;font-size:14px;overflow-wrap:anywhere}
article b{font-size:16px}
article button{width:100%;font-size:14px}
.tags{display:flex;flex-wrap:wrap;gap:6px}
.tag{font-size:13px;padding:3px 8px;color:#111;text-decoration:none;border:3px solid var(--c,#999);border-radius:99px;background:#fff}
.tag.browser{background:var(--c,#999)}
.tag:hover{text-decoration:underline}
<?php foreach ($colours ?? [] as $c => $hue) echo ".g$c{--c:hsl($hue 80% 72%)}\n" ?>
.empty{grid-column:1/-1;padding:40px 0;text-align:center}
.bar{padding:0 16px 24px;display:flex;gap:16px}
.login{max-width:340px;margin:15vh auto;padding:24px;background:#d9d9d9;border:1px solid #111}
.login input{font:inherit;width:100%;padding:10px;margin:6px 0 14px;border:1px solid #111}
</style>
</head>
<body>
<?php if (!$in): ?>
<div class="login">
  <h1>דמיון – ניהול ציורים</h1>
  <?php if ($error): ?><p role="alert"><?= $h($error) ?></p><?php endif ?>
  <?php if ($hash === ''): ?><p>עוד לא נקבעה סיסמה. מריצים <code dir="ltr">./deploy.sh password</code></p>
  <?php else: ?>
  <form method="post"><input type="hidden" name="csrf" value="<?= $h($_SESSION['csrf']) ?>"><input type="hidden" name="do" value="login">
    <label for="password">סיסמה</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
    <button class="strong">כניסה</button></form>
  <?php endif ?>
</div>
<?php else: ?>
<header>
  <h1>דמיון</h1>
  <?php foreach ($tabs as $k => [$label, $s]): ?><a href="?show=<?= $k ?>"<?= $k === $show ? ' aria-current="page"' : '' ?>><?= $label ?> (<?= $count[$s] ?? 0 ?>)</a><?php endforeach ?>
  <div class="end">
    <?= $button('approve', $approve ? 'לבטל אישור מראש' : 'לדרוש אישור מראש', ['to' => $approve ? '0' : '1'], $approve ? 'on' : '') ?>
    <?= $button('paused', $paused ? 'לפתוח לציורים' : 'לעצור ציורים חדשים', ['to' => $paused ? '0' : '1'], $paused ? 'on' : '') ?>
    <?= $button('logout', 'יציאה') ?>
  </div>
</header>
<?php if ($error): ?><p class="note" role="alert"><?= $h($error) ?></p><?php endif ?>
<?php if ($paused): ?><p class="note">האתר לא מקבל עכשיו ציורים חדשים. מי שמצייר רואה את היצור שלו, אבל הוא לא מגיע לגלריה.</p><?php endif ?>
<?php if ($approve): ?><p class="note">ציורים חדשים מופיעים באתר רק אחרי אישור.</p><?php endif ?>
<?php if ($group): ?><p class="note">כל הציורים מ<?= $name($group) ?>, כולל מוסתרים וממתינים. <a href="?show=shown">חזרה לכל הציורים</a></p><?php endif ?>
<main>
<?php if (!$list): ?><p class="empty">אין כאן ציורים.</p><?php endif ?>
<?php foreach ($list as $p): $who = ['id' => $p['id']]; ?>
  <article>
    <img loading="lazy" src="?image=<?= $h($p['id']) ?>" alt="<?= $names[$p['part']] ?>">
    <p><b><?= $h($p['word']) ?></b><br><?= $names[$p['part']] ?> · <?= $p['at'] ? (new DateTime('@' . $p['at']))->setTimezone(new DateTimeZone('Asia/Jerusalem'))->format('d/m H:i') : 'חלק פתיחה' ?><?= $group ? ' · ' . [PENDING => 'ממתין', SHOWN => 'באתר', HIDDEN => 'מוסתר'][(int) $p['status']] : '' ?></p>
    <?php $tags = ($p['all_browser'] > 1 ? $tag($p['browser']) : '') . ($p['all_network'] > 1 && $p['all_network'] != $p['all_browser'] ? $tag($p['network']) : '');
    if ($tags) echo '<div class="tags">' . $tags . '</div>' ?>
    <?php if ((int) $p['status'] !== SHOWN) echo $button('restore', (int) $p['status'] === PENDING ? 'לאשר' : 'להחזיר לאתר', $who, 'strong') ?>
    <?php if ((int) $p['status'] !== HIDDEN) {
        echo $button('hide', 'להסתיר', $who, $show === 'shown' ? 'strong' : '');
        if ($p['by_browser'] > 1) echo $button('hide_browser', "להסתיר הכל מאותו דפדפן ($p[by_browser])", $who, '', "להסתיר $p[by_browser] ציורים מאותו דפדפן?");
        if ($p['by_network'] > 1 && $p['by_network'] != $p['by_browser']) echo $button('hide_network', "להסתיר הכל מאותה רשת ($p[by_network])", $who, '', "להסתיר $p[by_network] ציורים מאותה רשת? ברשת של בצלאל אלה יכולים להיות הרבה אנשים שונים.");
    } ?>
  </article>
<?php endforeach ?>
</main>
<div class="bar">
  <?php if ($show === 'pending' && $list) echo $button('approve_all', 'לאשר את כולם', ['until' => time()], 'strong', 'לאשר את כל הציורים הממתינים?') ?>
  <?php if ($page > 1): ?><a href="?<?= $here ?>&amp;page=<?= $page - 1 ?>">הקודמים</a><?php endif ?>
  <?php if (count($list) === $per): ?><a href="?<?= $here ?>&amp;page=<?= $page + 1 ?>">הבאים</a><?php endif ?>
</div>
<script nonce="<?= $nonce ?>">
document.addEventListener('submit', e => { const b = e.target.querySelector('[data-ask]'); if (b && !confirm(b.dataset.ask)) e.preventDefault(); });
</script>
<?php endif ?>
</body>
</html>
