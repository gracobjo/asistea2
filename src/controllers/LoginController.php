<?php

namespace ASISTEA2\src\Controllers;

use ASISTEA2\Models\LoginModel;

class LoginController {
    public function index() {
        // Muestra la vista de login
        include VIEWS_PATH . 'login.php';
    }

    public function authenticate() {
        // Lógica para autenticar al usuario
        // Esto podría incluir validar las credenciales, iniciar sesión, etc.
        $loginModel = new LoginModel();
        // Por simplicidad, aquí simplemente redirigimos al usuario después de autenticar
        header('Location: /dashboard');
        exit();
    }
}
