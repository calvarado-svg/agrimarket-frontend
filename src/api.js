const API_URL = import.meta.env.VITE_AGRIMARKET_API_URL;

if (!API_URL) {
  throw new Error("Falta VITE_AGRIMARKET_API_URL en el archivo .env");
}

export async function api(path, { method = "GET", body, token, timeoutMs = 15000 } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("La solicitud tardó demasiado. Revisa la conexión o Neon.");
    }
    throw new Error(err?.message || "Error de red");
  } finally {
    window.clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Error de red");
  return data;
}
