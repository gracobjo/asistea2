<?php
/**
 * Entrada principal: la aplicación vive en el frontend React (build en frontend/dist).
 */
require_once __DIR__ . '/config/config.php';

$base = rtrim(constant('URL'), '/');
header('Location: ' . $base . '/frontend/dist/', true, 302);
exit;
