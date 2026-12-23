<?php
// The shared gallery, newest first, a page at a time: ?before= the last number already received.
require __DIR__ . '/lib.php';
guard(); only('GET');
$before = filter_var($_GET['before'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) ?: PHP_INT_MAX;
$n = cfg('gallery_page');
// A creature is shown only while every one of its parts is
$cols = implode(', ', array_map(fn($p) => "$p.id {$p}_id, $p.word {$p}_word, $p.file {$p}_file, $p.status {$p}_status", PARTS));
$rows = q("SELECT c.n, c.id, c.at, $cols FROM creatures c
    LEFT JOIN parts head ON head.id = c.head LEFT JOIN parts body ON body.id = c.body LEFT JOIN parts legs ON legs.id = c.legs
    WHERE c.n < ? AND COALESCE(head.status, 1) = 1 AND COALESCE(body.status, 1) = 1 AND COALESCE(legs.status, 1) = 1
    ORDER BY c.n DESC LIMIT ?", [$before, $n + 1])->fetchAll();
$more = count($rows) > $n;
$rows = array_slice($rows, 0, $n);
answer(['creatures' => array_map(function ($r) {
    $c = ['id' => $r['id'], 'at' => $r['at'] * 1000];
    foreach (PARTS as $p) $c[$p] = $r["{$p}_id"] === null ? null
        : part_out(['id' => $r["{$p}_id"], 'part' => $p, 'word' => $r["{$p}_word"], 'file' => $r["{$p}_file"]]);
    return $c;
}, $rows), 'next' => $more ? end($rows)['n'] : null]);
