import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { apiGet } from "../api/client";
import { Link } from "react-router-dom";

type ExpenseRow = {
  id: number;
  title: string;
  amount: string | number;
  category_id: number;
  date: string;
  id_user: number;
  category_name: string | null;
};

type Summary = {
  ok: boolean;
  user: {
    id: number;
    username: string;
    role: string;
    budget: number;
    name: string | null;
  };
  totalThisMonth: number;
  maxThisMonth: number;
  recentExpenses: ExpenseRow[];
};

export function DashboardPage() {
  const { user, logout } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiGet<Summary>("dashboard/summary")
      .then(setSummary)
      .catch(() => setErr("No se pudo cargar el resumen."));
  }, []);

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>Panel</h1>
          <p className="muted">
            Hola, {user?.name?.trim() || user?.username} ({user?.role})
          </p>
          <div className="actions">
            <Link className="btn" to="/expenses">
              Gastos (CRUD)
            </Link>
            <Link className="btn" to="/kpis">
              KPIs
            </Link>
          </div>
        </div>
        <button type="button" className="btn ghost" onClick={() => logout()}>
          Cerrar sesión
        </button>
      </header>

      {err ? <div className="banner error">{err}</div> : null}

      {!summary && !err ? (
        <p className="muted">Cargando datos…</p>
      ) : summary ? (
        <>
          <section className="grid stats">
            <div className="card stat">
              <span className="muted">Total este mes</span>
              <strong>{formatMoney(summary.totalThisMonth)}</strong>
            </div>
            <div className="card stat">
              <span className="muted">Gasto máximo (mes)</span>
              <strong>{formatMoney(summary.maxThisMonth)}</strong>
            </div>
            <div className="card stat">
              <span className="muted">Presupuesto</span>
              <strong>{formatMoney(summary.user.budget)}</strong>
            </div>
          </section>

          <section className="card table-card">
            <h2>Últimos movimientos</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Concepto</th>
                    <th>Categoría</th>
                    <th className="num">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="muted">
                        No hay gastos registrados.
                      </td>
                    </tr>
                  ) : (
                    summary.recentExpenses.map((r) => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td>{r.title}</td>
                        <td>{r.category_name ?? "—"}</td>
                        <td className="num">{formatMoney(Number(r.amount))}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

function formatMoney(n: number): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(n);
}
