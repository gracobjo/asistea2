import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function SignupPage() {
  const { user, register } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await register(username.trim(), password, name.trim() || undefined);
    } catch (e) {
      const msg =
        e instanceof Error && e.message === "usuario_existe"
          ? "Ese nombre de usuario ya está en uso."
          : e instanceof Error && e.message === "datos_invalidos"
            ? "Usuario demasiado corto o contraseña muy corta (mín. 4 caracteres)."
            : "No se pudo completar el registro.";
      setError(msg);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="shell center">
      <div className="card login-card">
        <h1>Crear cuenta</h1>
        <p className="muted subtitle">Asistea</p>
        <form onSubmit={onSubmit} className="stack">
          {error ? <div className="banner error">{error}</div> : null}
          <label className="field">
            <span>Nombre (opcional)</span>
            <input
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={pending}
            />
          </label>
          <label className="field">
            <span>Usuario</span>
            <input
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={pending}
            />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
            />
          </label>
          <button type="submit" className="btn primary" disabled={pending}>
            {pending ? "Creando…" : "Registrarse"}
          </button>
        </form>
        <p className="muted footnote">
          ¿Ya tienes cuenta? <Link to="/login">Iniciar sesión</Link>
        </p>
      </div>
    </div>
  );
}
