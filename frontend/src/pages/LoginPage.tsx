import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function LoginPage() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
      await login(username.trim(), password);
    } catch {
      setError("Usuario o contraseña incorrectos.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="shell center">
      <div className="card login-card">
        <h1>Asistea</h1>
        <p className="muted subtitle">Control de gastos</p>
        <form onSubmit={onSubmit} className="stack">
          {error ? <div className="banner error">{error}</div> : null}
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
            />
          </label>
          <button type="submit" className="btn primary" disabled={pending}>
            {pending ? "Entrando…" : "Iniciar sesión"}
          </button>
        </form>
        <p className="muted footnote">
          ¿No tienes cuenta? <Link to="/signup">Registrarse</Link>
        </p>
      </div>
    </div>
  );
}
