// ui-helpers.js -- Small DOM/formatting utilities shared across the app.

// Escape text so stream names like "<IMA-3>" render literally (no HTML injection).
function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

// Format a number with up to `d` decimals; show a dash for empty/NaN.
function fmt(v, d) {
  if (d == null) d = 3;
  if (v == null || v === "" || isNaN(v)) return "—";
  return Number(v).toLocaleString(undefined, { maximumFractionDigits: d });
}

// Format a 0..1 ratio as a percentage.
function pct(v, d) {
  if (d == null) d = 1;
  if (v == null || isNaN(v)) return "—";
  return (v * 100).toFixed(d) + "%";
}

// Show a brief toast message (uses the #toast element in index.html).
function toast(msg, isError) {
  var t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "show" + (isError ? " err" : "");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(function () { t.className = ""; }, 4000);
}

// Trigger a client-side download of a JSON object.
function downloadJSON(obj, filename) {
  var blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}

window.UI = { esc: esc, fmt: fmt, pct: pct, toast: toast, downloadJSON: downloadJSON };
