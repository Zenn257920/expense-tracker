export type User = { id: string; name: string; email: string; emailVerified: boolean };
export type Method = "GET" | "POST" | "PATCH" | "DELETE";
const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
export const apiOrigin = (configured || "https://expense.kaunghtetzanthar.com").replace(/\/+$/, "");
if (!/^https:\/\/[a-z\d.-]+(?::\d+)?$/i.test(apiOrigin)) {
  throw new Error("EXPO_PUBLIC_API_URL must be an HTTPS origin without a path.");
}
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function request<T>(path: string, method: Method = "GET", body?: unknown): Promise<T> {
  if (!/^\/[a-z]/i.test(path)) throw new Error("Invalid API path.");
  const headers: Record<string,string> = { Accept: "application/json" };
  if (method !== "GET") headers.Origin = apiOrigin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  // Native networking owns the host-scoped, HttpOnly Better Auth cookie.
  // Never copy the cookie, response token, password, or auth data to JS storage.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(apiOrigin + "/api" + path, {
      method, headers, credentials: "include",
      signal: controller.signal,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    let data: { message?: unknown } | null = null;
    try { data = await response.json(); } catch { /* Handle non-API responses below. */ }
    if (!response.ok) {
      throw new ApiError(response.status,
        typeof data?.message === "string" ? data.message : `Request failed (${response.status}).`);
    }
    if (data === null && response.status !== 204 && path !== "/auth/get-session") {
      throw new ApiError(response.status, "The server did not return API data.");
    }
    return data as T;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The request timed out. Refresh before retrying a save.");
    if (error instanceof TypeError) throw new Error("Can't reach MyFinance. Check your internet connection.");
    throw error;
  } finally { clearTimeout(timeout); }
}

export const session = async () => (await request<{ user: User } | null>("/auth/get-session"))?.user ?? null;
export async function signIn(email: string, password: string) {
  await request<unknown>("/auth/sign-in/email", "POST", { email: email.trim(), password, rememberMe: true });
  const user = await session();
  if (!user) throw new Error("The server did not establish a mobile session. Try signing in again.");
  return user;
}
export const query = (args: Record<string, string | number | undefined>) => {
  const values = Object.entries(args).filter(([, v]) => v !== undefined && v !== "");
  return values.length ? "?" + values.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&") : "";
};
