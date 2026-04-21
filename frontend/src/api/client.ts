const API_SCRIPT = "/asistea2/api/index.php";

function qs(route: string, params?: Record<string, string | number | undefined | null>): string {
  const url = new URL(API_SCRIPT, window.location.origin);
  url.searchParams.set("route", route);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === "") continue;
      url.searchParams.set(k, String(v));
    }
  }
  return url.pathname + url.search;
}

export async function apiGet<T>(
  route: string,
  params?: Record<string, string | number | undefined | null>
): Promise<T> {
  const res = await fetch(qs(route, params), {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const data = (await res.json()) as T;
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
  return data;
}

export async function apiPost<T>(route: string, body: object): Promise<T> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null) continue;
    params.set(k, String(v));
  }
  const res = await fetch(qs(route), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
    },
    body: params.toString(),
  });
  const data = (await res.json()) as T;
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
  return data;
}
