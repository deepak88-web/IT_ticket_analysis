const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export async function request(path, options = {}) {
  const url = API_BASE_URL ? `${API_BASE_URL}${path}` : `/api${path}`;
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload.detail === "string" ? payload.detail : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload;
}

export const getFilters = () => request("/filters");
export const getHealth = () => request("/health");
export const getMttr = () => request("/mttr");
export const analyzeTicket = (ticket, apiKey) => request("/analyze", {
  method: "POST",
  headers: { "X-OpenAI-API-Key": apiKey },
  body: JSON.stringify(ticket),
});
export const sendFeedback = (feedback) => request("/feedback", { method: "POST", body: JSON.stringify(feedback) });
