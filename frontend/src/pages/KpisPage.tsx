import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiGet } from "../api/client";

type ByCategoryRow = {
  category_id: number;
  category_name: string;
  category_color: string;
  total: string | number;
  count: string | number;
};

type ByMonthRow = { ym: string; total: string | number };

type KpisResponse = {
  ok: boolean;
  byCategory: ByCategoryRow[];
  byMonth: ByMonthRow[];
};

export function KpisPage() {
  const [data, setData] = useState<KpisResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiGet<KpisResponse>("kpis/this-month")
      .then(setData)
      .catch(() => setErr("No se pudieron cargar los KPIs."));
  }, []);

  const top = useMemo(() => {
    if (!data) return null;
    const sum = data.byCategory.reduce((acc, r) => acc + Number(r.total), 0);
    const top1 = data.byCategory[0];
    return { sum, top1 };
  }, [data]);

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>KPIs</h1>
          <p className="muted">Resumen por categoría y últimos 6 meses.</p>
          <div className="actions">
            <Link className="btn ghost" to="/">
              Volver al panel
            </Link>
            <Link className="btn" to="/expenses">
              Ir a Gastos
            </Link>
          </div>
        </div>
      </header>

      {err ? <div className="banner error">{err}</div> : null}

      {!data && !err ? <p className="muted">Cargando…</p> : null}

      {data ? (
        <>
          <section className="grid stats">
            <div className="card stat">
              <span className="muted">Gasto (mes) total</span>
              <strong>{formatMoney(top?.sum ?? 0)}</strong>
            </div>
            <div className="card stat">
              <span className="muted">Top categoría</span>
              <strong>
                {top?.top1
                  ? `${top.top1.category_name} · ${formatMoney(Number(top.top1.total))}`
                  : "—"}
              </strong>
            </div>
          </section>

          <section className="grid two">
            <div className="card table-card">
              <h2>Por categoría (este mes)</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Categoría</th>
                      <th className="num">Operaciones</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byCategory.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="muted">
                          Sin datos.
                        </td>
                      </tr>
                    ) : (
                      data.byCategory.map((r) => (
                        <tr key={r.category_id}>
                          <td>
                            <span
                              className="pill"
                              style={{ borderColor: r.category_color ?? undefined }}
                            >
                              {r.category_name}
                            </span>
                          </td>
                          <td className="num">{Number(r.count)}</td>
                          <td className="num">{formatMoney(Number(r.total))}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h2>Últimos 6 meses</h2>
              <div className="bars">
                {data.byMonth.length === 0 ? (
                  <p className="muted">Sin datos.</p>
                ) : (
                  <Bars rows={data.byMonth} />
                )}
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

function Bars({ rows }: { rows: ByMonthRow[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.total)));
  return (
    <div className="bar-list">
      {rows.map((r) => {
        const v = Number(r.total);
        const w = Math.max(2, Math.round((v / max) * 100));
        return (
          <div key={r.ym} className="bar-row">
            <div className="bar-label">
              <span>{r.ym}</span>
              <span className="muted">{formatMoney(v)}</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${w}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function formatMoney(n: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    n
  );
}

