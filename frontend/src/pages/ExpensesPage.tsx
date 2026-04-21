import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiGet, apiPost } from "../api/client";
import { useAuth } from "../auth/AuthContext";

type Category = { id: number; name: string; color: string };
type UserRow = { id: number; username: string; role: string; name: string | null };

type Expense = {
  id: number;
  title: string;
  amount: string | number;
  category_id: number;
  category_name: string | null;
  category_color: string | null;
  date: string;
};

type ListResponse = { ok: boolean; items: Expense[] };
type CategoriesResponse = { ok: boolean; categories: Category[] };
type UsersResponse = { ok: boolean; users: UserRow[] };

export function ExpensesPage() {
  const { user } = useAuth();
  const isAdmin = (user?.role ?? "").trim().toLowerCase() === "admin";
  const [items, setItems] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<number>(0);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pending, setPending] = useState(false);

  const categoryOptions = useMemo(() => categories, [categories]);

  async function reload() {
    setLoading(true);
    setErr(null);
    try {
      const targetUserId =
        isAdmin ? (selectedUserId ?? user?.id ?? null) : (user?.id ?? null);

      const reqs: Promise<unknown>[] = [
        apiGet<CategoriesResponse>("categories/list"),
        apiGet<ListResponse>("expenses/list", isAdmin ? { userId: targetUserId ?? undefined } : undefined),
      ];
      if (isAdmin) {
        reqs.push(apiGet<UsersResponse>("admin/users/list"));
      }

      const [catsAny, listAny, usersAny] = await Promise.all(reqs);
      const cats = catsAny as CategoriesResponse;
      const list = listAny as ListResponse;
      setCategories(cats.categories);
      setItems(list.items);

      if (isAdmin) {
        const u = (usersAny as UsersResponse | undefined)?.users ?? [];
        setUsers(u);
        if (selectedUserId === null && user?.id) {
          setSelectedUserId(user.id);
        }
      }

      if (cats.categories.length && categoryId === 0) setCategoryId(cats.categories[0].id);
    } catch {
      setErr("No se pudieron cargar los gastos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, selectedUserId]);

  function startEdit(e: Expense) {
    setEditingId(e.id);
    setTitle(e.title);
    setAmount(String(e.amount));
    setCategoryId(e.category_id);
    setDate(e.date);
  }

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setAmount("");
    setDate(new Date().toISOString().slice(0, 10));
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setPending(true);
    setErr(null);
    try {
      const payload = {
        title: title.trim(),
        amount: Number(amount),
        categoryId,
        date,
        ...(isAdmin && selectedUserId ? { userId: selectedUserId } : {}),
        ...(editingId ? { id: editingId } : {}),
      };
      if (editingId) {
        await apiPost<{ ok: boolean }>("expenses/update", payload);
      } else {
        await apiPost<{ ok: boolean; id: number }>("expenses/create", payload);
      }
      resetForm();
      await reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setPending(false);
    }
  }

  async function onDelete(id: number) {
    if (!confirm("¿Borrar este gasto?")) return;
    setPending(true);
    setErr(null);
    try {
      await apiPost<{ ok: boolean }>("expenses/delete", { id });
      await reload();
      if (editingId === id) resetForm();
    } catch {
      setErr("No se pudo borrar el gasto.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>Gastos</h1>
          <p className="muted">Crear, editar y borrar movimientos.</p>
          <p className="muted">
            Sesión: <strong>{user?.username}</strong> · rol{" "}
            <strong>{user?.role}</strong>
          </p>
          <div className="actions">
            <Link className="btn ghost" to="/">
              Volver al panel
            </Link>
          </div>
        </div>
      </header>

      {err ? <div className="banner error">{err}</div> : null}

      {isAdmin ? (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2>Vista admin</h2>
          <p className="muted">Selecciona un usuario para ver su CRUD de gastos.</p>
          <div className="actions">
            <label className="field" style={{ minWidth: 280 }}>
              <span>Usuario</span>
              <select
                value={selectedUserId ?? ""}
                onChange={(e) => setSelectedUserId(Number(e.target.value))}
                disabled={pending || users.length === 0}
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} {u.role === "admin" ? "(admin)" : ""} {u.name ? `· ${u.name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn" type="button" onClick={reload} disabled={pending}>
              Recargar
            </button>
          </div>
        </section>
      ) : null}

      <section className="grid two">
        <div className="card">
          <h2>{editingId ? "Editar gasto" : "Nuevo gasto"}</h2>
          <form onSubmit={onSubmit} className="stack">
            <label className="field">
              <span>Concepto</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={pending}
              />
            </label>
            <label className="field">
              <span>Importe</span>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                disabled={pending}
              />
            </label>
            <label className="field">
              <span>Categoría</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                disabled={pending || categoryOptions.length === 0}
              >
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Fecha</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={pending}
              />
            </label>

            <div className="actions">
              <button className="btn primary" type="submit" disabled={pending}>
                {pending ? "Guardando…" : editingId ? "Guardar cambios" : "Crear"}
              </button>
              {editingId ? (
                <button
                  className="btn"
                  type="button"
                  onClick={resetForm}
                  disabled={pending}
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>
        </div>

        <div className="card table-card">
          <h2>Listado</h2>
          {loading ? (
            <p className="muted">Cargando…</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Concepto</th>
                    <th>Categoría</th>
                    <th className="num">Importe</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="muted">
                        No hay gastos.
                      </td>
                    </tr>
                  ) : (
                    items.map((r) => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td>{r.title}</td>
                        <td>
                          <span
                            className="pill"
                            style={{
                              borderColor: r.category_color ?? undefined,
                            }}
                          >
                            {r.category_name ?? "—"}
                          </span>
                        </td>
                        <td className="num">{formatMoney(Number(r.amount))}</td>
                        <td className="num">
                          <button
                            className="btn tiny"
                            type="button"
                            onClick={() => startEdit(r)}
                            disabled={pending}
                          >
                            Editar
                          </button>{" "}
                          <button
                            className="btn tiny danger"
                            type="button"
                            onClick={() => onDelete(r.id)}
                            disabled={pending}
                          >
                            Borrar
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function formatMoney(n: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    n
  );
}

