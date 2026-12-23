<?php
// Every limit in one place. The password and the secret key are NOT here: they live in the private data folder.
return [
    // Where the database and hidden drawings are kept. null = found automatically:
    // Cloudways' private_html (outside the web root) if there is one, otherwise data/ in the site's folder.
    'data_dir' => null,

    // One drawing
    'max_upload'  => 6 * 1024 * 1024,   // bytes
    'max_width'   => 1032,              // the drawing canvas in js/studio.js: 516 × 708, doubled
    'max_height'  => 1416,
    'max_word'    => 14,                // letters, as in the form

    // The pass handed out when someone starts to draw
    'pass_min_age' => 3,                // seconds: nobody draws faster than this
    'pass_max_age' => 12 * 3600,

    // How many drawings may be saved: [how many, in how many seconds].
    // The network limits are generous on purpose: everyone on Bezalel's Wi-Fi may share one address.
    'per_browser' => [[20, 300], [150, 3600]],
    'per_network' => [[60, 60], [1500, 3600]],
    'whole_site'  => [[120, 60], [6000, 86400]],
    'tries'       => [[240, 60]],       // per network, counting refused ones too: checking a picture costs work
    'admin_logins' => [[30, 600]],      // wrong passwords per network

    // The site stops accepting drawings beyond this
    'max_parts' => 20000,
    'max_bytes' => 2 * 1024 * 1024 * 1024,

    'gallery_page' => 24,               // divides by 3 and by 2, so rows stay full
];
