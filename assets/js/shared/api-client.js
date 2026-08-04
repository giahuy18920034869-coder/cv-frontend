// api-client.js -- The only bridge between the browser and the backend.
// The frontend never contains the sizing formulas; it just packages numbers as
// JSON, sends them to the backend, and receives the already-computed result.

const API = window.APP_CONFIG.API_BASE_URL;

async function apiGet(path) {
  const res = await fetch(API + path);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || ("API error " + res.status));
  return data;
}

async function apiPost(path, body) {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || ("API error " + res.status));
  return data;
}

window.ApiClient = {
  getFormulas: () => apiGet("/formulas"),   // services, required inputs, labels, trims
  health:      () => apiGet("/health"),
  calculate:   (payload) => apiPost("/calculate", payload),
};
