export async function api(path, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  try {
    const token = sessionStorage.getItem("agendar-admin-token");
    if (token && !headers.authorization) headers.authorization = `Bearer ${token}`;
  } catch {
    // Private browsing can block storage. The request continues without a password.
  }
  if (options.body && !(options.body instanceof FormData) && !headers["content-type"]) {
    headers["content-type"] = "application/json";
  }

  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const error = new Error(data?.code || "request_failed");
    error.status = response.status;
    error.code = data?.code || "request_failed";
    throw error;
  }

  return data;
}
