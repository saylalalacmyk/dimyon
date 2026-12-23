<?php
// Someone starts to draw: gives them a pass, and two parts by other people to join.
require __DIR__ . '/lib.php';
guard(); only('POST'); same_site();
$part = $_POST['part'] ?? '';
if (!is_string($part) || !in_array($part, PARTS, true)) refuse(400, 'part');
$mates = [];
foreach (PARTS as $p) if ($p !== $part) { $m = random_part($p); $mates[$p] = $m ? part_out($m) : null; }
answer(new_pass() + ['wait' => cfg('pass_min_age'), 'mates' => $mates]);
