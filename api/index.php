<?php
/**
 * API JSON para el frontend React (misma sesión PHP que la app legacy).
 */
declare(strict_types=1);

require_once __DIR__ . '/../config/config.php';

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$route = $_GET['route'] ?? '';

$input = [];
if ($method === 'POST' || $method === 'PUT') {
    // Soporta JSON (fetch) y form-data/x-www-form-urlencoded (fallback).
    $raw = file_get_contents('php://input') ?: '';
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        $input = $decoded;
    } elseif (!empty($_POST)) {
        $input = $_POST;
    } else {
        $input = [];
    }
}

function json_out(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $ports = [];
    if (defined('DB_PORT') && is_numeric(constant('DB_PORT'))) {
        $ports[] = (int) constant('DB_PORT');
    }
    // Puertos típicos en Windows/Laragon cuando 3306 está ocupado.
    foreach ([3306, 3307, 3308] as $p) {
        if (!in_array($p, $ports, true)) {
            $ports[] = $p;
        }
    }

    $lastError = null;
    foreach ($ports as $port) {
        try {
            $dsn = 'mysql:host=' . HOST . ';port=' . $port . ';dbname=' . DB . ';charset=' . CHARSET;
            $candidate = new PDO($dsn, USER, PASSWORD, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);

            // Validación: ¿esta BD tiene tablas esperadas?
            $st = $candidate->prepare("SHOW TABLES LIKE 'users'");
            $st->execute();
            $hasUsers = (bool) $st->fetch();

            $st = $candidate->prepare("SHOW TABLES LIKE 'expenses'");
            $st->execute();
            $hasExpenses = (bool) $st->fetch();

            if ($hasUsers || $hasExpenses) {
                $pdo = $candidate;
                return $pdo;
            }

            // Si conecta pero no hay tablas, seguimos probando (posible MySQL “equivocado”).
            $lastError = new RuntimeException('BD sin tablas esperadas en puerto ' . $port);
        } catch (Throwable $e) {
            $lastError = $e;
            continue;
        }
    }

    throw new RuntimeException('No se pudo conectar a la BD correcta', 0, $lastError);
}

function table_exists(string $table): bool
{
    static $cache = [];
    if (array_key_exists($table, $cache)) {
        return (bool) $cache[$table];
    }
    try {
        // Evitar placeholders en SHOW TABLES (compatibilidad).
        $t = str_replace(['\\', '%', '_', "'"], ['\\\\', '\\%', '\\_', "\\'"], $table);
        $st = db()->query("SHOW TABLES LIKE '{$t}'");
        $cache[$table] = (bool) $st->fetch();
        return (bool) $cache[$table];
    } catch (Throwable $e) {
        $cache[$table] = false;
        return false;
    }
}

function session_user_id(): ?int
{
    if (!isset($_SESSION['user'])) {
        return null;
    }
    $id = $_SESSION['user'];
    return is_numeric($id) ? (int) $id : null;
}

function normalize_user(array $row, string $source): array
{
    // Normaliza para que el frontend tenga siempre el mismo shape.
    if ($source === 'users') {
        return [
            'id' => (int) ($row['id'] ?? 0),
            'username' => (string) ($row['username'] ?? ''),
            'role' => (string) ($row['role'] ?? 'user'),
            'budget' => (float) ($row['budget'] ?? 0),
            'photo' => $row['photo'] ?? '',
            'name' => $row['name'] ?? '',
        ];
    }

    // Tabla legacy: usuarios(id, nombre, contraseña)
    return [
        'id' => (int) ($row['id'] ?? 0),
        'username' => (string) ($row['nombre'] ?? ''),
        'role' => 'user',
        'budget' => 0.0,
        'photo' => '',
        'name' => (string) ($row['nombre'] ?? ''),
    ];
}

function load_user(int $id): ?array
{
    if (table_exists('users')) {
        $st = db()->prepare('SELECT id, username, role, budget, photo, name FROM users WHERE id = :id LIMIT 1');
        $st->execute(['id' => $id]);
        $row = $st->fetch();
        return $row ? normalize_user($row, 'users') : null;
    }

    if (table_exists('usuarios')) {
        $st = db()->prepare('SELECT id, nombre, contraseña FROM usuarios WHERE id = :id LIMIT 1');
        $st->execute(['id' => $id]);
        $row = $st->fetch();
        return $row ? normalize_user($row, 'usuarios') : null;
    }

    return null;
}

function require_auth(): array
{
    $uid = session_user_id();
    if ($uid === null) {
        json_out(401, ['ok' => false, 'error' => 'no_autenticado']);
    }
    $user = load_user($uid);
    if ($user === null) {
        $_SESSION = [];
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_destroy();
        }
        json_out(401, ['ok' => false, 'error' => 'sesion_invalida']);
    }
    return $user;
}

function require_admin(): array
{
    $user = require_auth();
    if (($user['role'] ?? '') !== 'admin') {
        json_out(403, ['ok' => false, 'error' => 'no_autorizado']);
    }
    return $user;
}

// --- Rutas ---

if ($route === 'debug/dbinfo' && $method === 'GET') {
    try {
        $dbName = (string) (db()->query('SELECT DATABASE() AS db')->fetch()['db'] ?? '');
        $ver = (string) (db()->query('SELECT VERSION() AS v')->fetch()['v'] ?? '');
        $hasUsers = table_exists('users');
        $hasUsuarios = table_exists('usuarios');
        json_out(200, [
            'ok' => true,
            'config' => ['HOST' => HOST, 'DB' => DB, 'USER' => USER, 'CHARSET' => CHARSET],
            'runtime' => ['database' => $dbName, 'version' => $ver],
            'tables' => ['users' => $hasUsers, 'usuarios' => $hasUsuarios],
        ]);
    } catch (Throwable $e) {
        json_out(500, ['ok' => false, 'error' => 'debug_error']);
    }
}

if ($route === 'admin/reset-password' && $method === 'POST') {
    require_admin();
    if (!table_exists('users')) {
        json_out(500, ['ok' => false, 'error' => 'tabla_users_no_existe']);
    }

    $username = trim((string) ($input['username'] ?? ''));
    $newPassword = (string) ($input['password'] ?? '');
    if ($username === '' || $newPassword === '') {
        json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
    }

    $st = db()->prepare('SELECT id FROM users WHERE username = :u LIMIT 1');
    $st->execute(['u' => $username]);
    $row = $st->fetch();
    if (!$row) {
        json_out(404, ['ok' => false, 'error' => 'no_encontrado']);
    }

    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    $st = db()->prepare('UPDATE users SET password = :p WHERE id = :id');
    $st->execute(['p' => $hash, 'id' => (int) $row['id']]);

    json_out(200, ['ok' => true]);
}

if ($route === 'admin/users/list' && $method === 'GET') {
    require_admin();
    if (!table_exists('users')) {
        json_out(500, ['ok' => false, 'error' => 'tabla_users_no_existe']);
    }
    $rows = db()->query('SELECT id, username, role, name FROM users ORDER BY username ASC')->fetchAll();
    json_out(200, ['ok' => true, 'users' => $rows]);
}

if ($route === 'categories/list' && $method === 'GET') {
    require_auth();
    $rows = db()->query('SELECT id, name, color FROM categories ORDER BY name ASC')->fetchAll();
    json_out(200, ['ok' => true, 'categories' => $rows]);
}

if ($route === 'expenses/list' && $method === 'GET') {
    $user = require_auth();
    $uid = (int) $user['id'];
    $targetUid = $uid;
    if (isset($_GET['userId']) && $_GET['userId'] !== '') {
        if (($user['role'] ?? '') !== 'admin') {
            json_out(403, ['ok' => false, 'error' => 'no_autorizado']);
        }
        if (!is_numeric($_GET['userId'])) {
            json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
        }
        $targetUid = (int) $_GET['userId'];
    }

    $limit = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(100, (int) $_GET['limit'])) : 50;
    $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) ? max(0, (int) $_GET['offset']) : 0;

    $sql = 'SELECT e.id, e.title, e.amount, e.category_id, e.date, e.id_user, c.name AS category_name, c.color AS category_color
            FROM expenses e
            LEFT JOIN categories c ON c.id = e.category_id
            WHERE e.id_user = :uid
            ORDER BY e.date DESC, e.id DESC
            LIMIT :off, :lim';

    $st = db()->prepare($sql);
    $st->bindValue(':uid', $targetUid, PDO::PARAM_INT);
    $st->bindValue(':off', $offset, PDO::PARAM_INT);
    $st->bindValue(':lim', $limit, PDO::PARAM_INT);
    $st->execute();
    $rows = $st->fetchAll();

    json_out(200, ['ok' => true, 'items' => $rows, 'limit' => $limit, 'offset' => $offset, 'userId' => $targetUid]);
}

if ($route === 'expenses/create' && $method === 'POST') {
    $user = require_auth();
    $uid = (int) $user['id'];
    $targetUid = $uid;
    if (isset($input['userId']) && $input['userId'] !== '' && $input['userId'] !== null) {
        if (($user['role'] ?? '') !== 'admin') {
            json_out(403, ['ok' => false, 'error' => 'no_autorizado']);
        }
        if (!is_numeric($input['userId'])) {
            json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
        }
        $targetUid = (int) $input['userId'];
    }

    $title = trim((string) ($input['title'] ?? ''));
    $amount = (float) ($input['amount'] ?? 0);
    $categoryId = (int) ($input['categoryId'] ?? 0);
    $date = (string) ($input['date'] ?? '');

    if ($title === '' || $amount <= 0 || $categoryId <= 0 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
    }

    $st = db()->prepare('INSERT INTO expenses (title, amount, category_id, date, id_user) VALUES (:t, :a, :c, :d, :u)');
    $st->execute(['t' => $title, 'a' => $amount, 'c' => $categoryId, 'd' => $date, 'u' => $targetUid]);
    $id = (int) db()->lastInsertId();

    json_out(201, ['ok' => true, 'id' => $id]);
}

if ($route === 'expenses/update' && $method === 'POST') {
    $user = require_auth();
    $uid = (int) $user['id'];

    $id = (int) ($input['id'] ?? 0);
    $title = trim((string) ($input['title'] ?? ''));
    $amount = (float) ($input['amount'] ?? 0);
    $categoryId = (int) ($input['categoryId'] ?? 0);
    $date = (string) ($input['date'] ?? '');

    if ($id <= 0 || $title === '' || $amount <= 0 || $categoryId <= 0 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
    }

    if (($user['role'] ?? '') === 'admin') {
        $st = db()->prepare('UPDATE expenses SET title = :t, amount = :a, category_id = :c, date = :d WHERE id = :id');
        $st->execute(['t' => $title, 'a' => $amount, 'c' => $categoryId, 'd' => $date, 'id' => $id]);
        if ($st->rowCount() === 0) {
            json_out(404, ['ok' => false, 'error' => 'no_encontrado']);
        }
    } else {
        $st = db()->prepare('UPDATE expenses SET title = :t, amount = :a, category_id = :c, date = :d WHERE id = :id AND id_user = :u');
        $st->execute(['t' => $title, 'a' => $amount, 'c' => $categoryId, 'd' => $date, 'id' => $id, 'u' => $uid]);
        if ($st->rowCount() === 0) {
            json_out(404, ['ok' => false, 'error' => 'no_encontrado']);
        }
    }
    json_out(200, ['ok' => true]);
}

if ($route === 'expenses/delete' && $method === 'POST') {
    $user = require_auth();
    $uid = (int) $user['id'];
    $id = (int) ($input['id'] ?? 0);
    if ($id <= 0) {
        json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
    }
    if (($user['role'] ?? '') === 'admin') {
        $st = db()->prepare('DELETE FROM expenses WHERE id = :id');
        $st->execute(['id' => $id]);
        if ($st->rowCount() === 0) {
            json_out(404, ['ok' => false, 'error' => 'no_encontrado']);
        }
    } else {
        $st = db()->prepare('DELETE FROM expenses WHERE id = :id AND id_user = :u');
        $st->execute(['id' => $id, 'u' => $uid]);
        if ($st->rowCount() === 0) {
            json_out(404, ['ok' => false, 'error' => 'no_encontrado']);
        }
    }
    json_out(200, ['ok' => true]);
}

if ($route === 'kpis/this-month' && $method === 'GET') {
    $user = require_auth();
    $uid = (int) $user['id'];
    $year = date('Y');
    $month = date('m');

    $st = db()->prepare(
        'SELECT c.id AS category_id, c.name AS category_name, c.color AS category_color,
                SUM(e.amount) AS total, COUNT(e.id) AS count
         FROM categories c
         LEFT JOIN expenses e
           ON e.category_id = c.id
          AND e.id_user = :uid
          AND YEAR(e.date) = :y
          AND MONTH(e.date) = :m
         GROUP BY c.id, c.name, c.color
         HAVING total IS NOT NULL
         ORDER BY total DESC'
    );
    $st->execute(['uid' => $uid, 'y' => $year, 'm' => $month]);
    $byCategory = $st->fetchAll();

    $st = db()->prepare(
        'SELECT DATE_FORMAT(date, "%Y-%m") AS ym, SUM(amount) AS total
         FROM expenses
         WHERE id_user = :uid
         GROUP BY ym
         ORDER BY ym DESC
         LIMIT 6'
    );
    $st->execute(['uid' => $uid]);
    $byMonth = array_reverse($st->fetchAll());

    json_out(200, ['ok' => true, 'byCategory' => $byCategory, 'byMonth' => $byMonth]);
}

if ($route === 'auth/me' && $method === 'GET') {
    $uid = session_user_id();
    if ($uid === null) {
        json_out(200, ['ok' => true, 'user' => null]);
    }
    $user = load_user($uid);
    json_out(200, ['ok' => true, 'user' => $user]);
}

if ($route === 'auth/register' && $method === 'POST') {
    $username = trim((string) ($input['username'] ?? ''));
    $password = (string) ($input['password'] ?? '');
    if (strlen($username) < 2 || strlen($password) < 4) {
        json_out(400, ['ok' => false, 'error' => 'datos_invalidos']);
    }
    $st = db()->prepare('SELECT id FROM users WHERE username = :u LIMIT 1');
    $st->execute(['u' => $username]);
    if ($st->fetch()) {
        json_out(409, ['ok' => false, 'error' => 'usuario_existe']);
    }
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $name = trim((string) ($input['name'] ?? ''));
    $displayName = $name !== '' ? $name : '';
    $st = db()->prepare(
        'INSERT INTO users (username, password, role, budget, photo, name) VALUES (:u, :p, :role, 0, "", :name)'
    );
    $st->execute([
        'u' => $username,
        'p' => $hash,
        'role' => 'user',
        'name' => $displayName,
    ]);
    $newId = (int) db()->lastInsertId();
    $_SESSION['user'] = $newId;
    $safe = load_user($newId);
    json_out(201, ['ok' => true, 'user' => $safe]);
}

if ($route === 'auth/login' && $method === 'POST') {
    $username = trim((string) ($input['username'] ?? ''));
    $password = (string) ($input['password'] ?? '');
    if ($username === '' || $password === '') {
        json_out(400, ['ok' => false, 'error' => 'credenciales_vacias']);
    }

    // 1) Esquema moderno: users(username, password hash)
    if (table_exists('users')) {
        $st = db()->prepare('SELECT * FROM users WHERE username = :u LIMIT 1');
        $st->execute(['u' => $username]);
        $row = $st->fetch();
        if ($row && isset($row['password']) && password_verify($password, (string) $row['password'])) {
            $_SESSION['user'] = (int) $row['id'];
            $safe = load_user((int) $row['id']);
            json_out(200, ['ok' => true, 'user' => $safe]);
        }
    }

    // 2) Esquema legacy: usuarios(nombre, contraseña en claro)
    if (table_exists('usuarios')) {
        $st = db()->prepare('SELECT * FROM usuarios WHERE nombre = :u LIMIT 1');
        $st->execute(['u' => $username]);
        $row = $st->fetch();
        if ($row) {
            $stored = (string) ($row['contraseña'] ?? '');
            // Acepta texto plano o hash (por si migras sin darte cuenta)
            $ok = hash_equals($stored, $password) || (str_starts_with($stored, '$2') && password_verify($password, $stored));
            if ($ok) {
                $_SESSION['user'] = (int) $row['id'];
                $safe = load_user((int) $row['id']);
                json_out(200, ['ok' => true, 'user' => $safe]);
            }
        }
    }

    json_out(401, ['ok' => false, 'error' => 'credenciales_incorrectas']);
}

if ($route === 'auth/logout' && $method === 'POST') {
    $_SESSION = [];
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
    json_out(200, ['ok' => true]);
}

if ($route === 'dashboard/summary' && $method === 'GET') {
    $user = require_auth();
    $uid = (int) $user['id'];
    $year = date('Y');
    $month = date('m');

    $st = db()->prepare(
        'SELECT SUM(amount) AS total FROM expenses WHERE YEAR(`date`) = :y AND MONTH(`date`) = :m AND id_user = :uid'
    );
    $st->execute(['y' => $year, 'm' => $month, 'uid' => $uid]);
    $totalThisMonth = (float) ($st->fetch()['total'] ?? 0);

    $st = db()->prepare(
        'SELECT MAX(amount) AS mx FROM expenses WHERE YEAR(`date`) = :y AND MONTH(`date`) = :m AND id_user = :uid'
    );
    $st->execute(['y' => $year, 'm' => $month, 'uid' => $uid]);
    $maxThisMonth = (float) ($st->fetch()['mx'] ?? 0);

    $st = db()->prepare(
        'SELECT e.id, e.title, e.amount, e.category_id, e.date, e.id_user, c.name AS category_name
         FROM expenses e
         LEFT JOIN categories c ON c.id = e.category_id
         WHERE e.id_user = :uid
         ORDER BY e.date DESC, e.id DESC
         LIMIT 8'
    );
    $st->execute(['uid' => $uid]);
    $recent = $st->fetchAll();

    json_out(200, [
        'ok' => true,
        'user' => $user,
        'totalThisMonth' => $totalThisMonth,
        'maxThisMonth' => $maxThisMonth,
        'recentExpenses' => $recent,
    ]);
}

json_out(404, ['ok' => false, 'error' => 'ruta_no_encontrada', 'route' => $route]);
