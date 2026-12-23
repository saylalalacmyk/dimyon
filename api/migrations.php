<?php
// The database's history. To change its shape: add a step at the END of the list, never edit one that has run.
// Each step runs once, in order, on every copy of the site (by deploy.sh, or on the first visit).
declare(strict_types=1);

function migrations(): array {
    return [
        // 1: the first tables
        function (PDO $db) {
            $db->exec("CREATE TABLE parts (
                id TEXT PRIMARY KEY, part TEXT NOT NULL, word TEXT NOT NULL, file TEXT NOT NULL,
                hash TEXT NOT NULL UNIQUE, bytes INTEGER NOT NULL, status INTEGER NOT NULL, at INTEGER NOT NULL,
                network TEXT, browser TEXT)");
            $db->exec('CREATE INDEX parts_pick ON parts (part, status)');
            $db->exec('CREATE INDEX parts_at ON parts (at)');
            $db->exec("CREATE TABLE creatures (
                n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, at INTEGER NOT NULL,
                head TEXT REFERENCES parts(id), body TEXT REFERENCES parts(id), legs TEXT REFERENCES parts(id))");
            $db->exec('CREATE TABLE hits (key TEXT NOT NULL, at INTEGER NOT NULL)');
            $db->exec('CREATE INDEX hits_key ON hits (key, at)');
            $db->exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
        },
        // 2: the starter parts, so the first visitors have something to join. From here on they are ordinary
        //    parts: the admin page can hide them.
        function (PDO $db) {
            $add = $db->prepare('INSERT OR IGNORE INTO parts (id, part, word, file, hash, bytes, status, at) VALUES (?, ?, ?, ?, ?, ?, 1, 0)');
            foreach (glob(ROOT . '/assets/starter/*.webp') ?: [] as $f) {
                [$part, $id] = explode('-', basename($f, '.webp'), 2);
                $to = uploads_dir() . "/$id.webp";
                if (!copy($f, $to)) throw new RuntimeException('cannot copy the starter parts');
                $add->execute([$id, $part, WORDS[$part], "$id.webp", hash_file('sha256', $f), filesize($f)]);
            }
        },
        // 3: a word of its own for each starter part, instead of the same word for every head, body or legs
        function (PDO $db) {
            $set = $db->prepare('UPDATE parts SET word = ? WHERE id = ?');
            foreach ([
                'mxyzbv3ellkt23u80a9' => 'בלון',
                'mxyzd1bbg5hqjor18qp' => 'מקרר',
                'mxyzdvgxh7vvg16eejo' => 'קפיץ',
                'mxyzf4csmkyzzvywy8h' => 'כרובית',
                'mxyzfx5hm3ajesyq4nb' => 'קקטוס',
                'mxyzgvvhunq7ccboi8o' => 'שבלול',
                'mxyzi1kdq9xf0y46wsc' => 'נורה',
                'mxyzji4pqtkrtsrpfb' => 'ארגז',
                'mxyzk590645ntwo3tey' => 'מזלג',
            ] as $id => $word) $set->execute([$word, $id]);
        },
    ];
}

function migrate(PDO $db): int {
    $steps = migrations();
    $at = fn() => (int) $db->query('PRAGMA user_version')->fetchColumn();
    if ($at() >= count($steps)) return 0;
    $done = 0;
    $db->exec('BEGIN IMMEDIATE');        // two visitors at once: the second waits, then finds the work done
    try {
        for ($i = $at(); $i < count($steps); $i++) { $steps[$i]($db); $db->exec('PRAGMA user_version = ' . ($i + 1)); $done++; }
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    return $done;
}
