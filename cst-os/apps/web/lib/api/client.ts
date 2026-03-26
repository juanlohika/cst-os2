const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, ...rest } = options;

  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(rest.headers ?? {}),
    },
  });

  if (!res.ok) {
    let body: unknown;
    try { body = await res.json(); } catch {}
    throw new ApiError(
      res.status,
      (body as { message?: string })?.message ?? `Request failed: ${res.status}`,
      body,
    );
  }

  // 204 No Content
  if (res.status === 204) return undefined as T;

  return res.json();
}

export const api = {
  get:    <T>(path: string, token?: string) =>
            request<T>(path, { method: "GET", token }),
  post:   <T>(path: string, body: unknown, token?: string) =>
            request<T>(path, { method: "POST", body: JSON.stringify(body), token }),
  patch:  <T>(path: string, body: unknown, token?: string) =>
            request<T>(path, { method: "PATCH", body: JSON.stringify(body), token }),
  delete: <T>(path: string, token?: string) =>
            request<T>(path, { method: "DELETE", token }),
};

export { ApiError };
