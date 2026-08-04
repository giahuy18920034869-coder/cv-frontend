// main.js -- Orchestrates the dashboard (interface A).
// Responsibilities:
//   1) Load metadata from the backend (/formulas): services, required inputs, labels, trims.
//   2) Let the user add streams manually OR import an HMB Excel file (auto-classified).
//   3) Build an editable card per stream, then POST /calculate and render results.
// All physics stays on the backend; this file only collects numbers and shows answers.

(function () {
  var esc = UI.esc, fmt = UI.fmt, toast = UI.toast;

  var META = null;                 // response of /formulas
  var STREAMS = [];                // list of stream objects (from import or manual)
  var CFG = {};                    // per-stream UI state keyed by stream id
  var ACTIVE = "gas";              // active service tab

  var DEFAULT_TRIM = {
    gas: "10000 Series Contoured Trim",
    liquid: "21000 Ser Cont Trim Linear",
    multiphase: "41000 Ser LO-DB Anti-cav 1-Stag",
  };

  // ---------- startup ----------
  async function init() {
    try {
      META = await ApiClient.getFormulas();
    } catch (e) {
      toast("Cannot reach backend: " + e.message + " (check config.js API_BASE_URL)", true);
      return;
    }
    document.getElementById("file").addEventListener("change", onImport);
    document.getElementById("addManual").addEventListener("click", addManualStream);
    document.querySelectorAll(".tab").forEach(function (t) {
      t.addEventListener("click", function () {
        document.querySelectorAll(".tab").forEach(function (x) { x.classList.remove("active"); });
        t.classList.add("active");
        ACTIVE = t.dataset.svc;
        renderAll();
      });
    });
    // Delegated buttons inside cards (survive re-renders):
    document.addEventListener("click", onClick);
    renderAll();
    toast("Connected to backend. " + META.trims.length + " trims available.");
  }

  // ---------- import / manual ----------
  async function onImport(e) {
    var file = e.target.files[0]; e.target.value = "";
    if (!file) return;
    try {
      var rows = await ExcelParser.readFirstSheet(file);
      var parsed = StreamParser.parseStreams(rows);
      if (!parsed.length) { toast("No streams found in that file.", true); return; }
      STREAMS = parsed;
      CFG = {};
      STREAMS.forEach(function (s) { CFG[s.id] = defaultCfg(s); });
      var counts = { gas: 0, liquid: 0, multiphase: 0 };
      STREAMS.forEach(function (s) { counts[s.service]++; });
      toast("Imported " + STREAMS.length + " streams (gas " + counts.gas +
            ", liquid " + counts.liquid + ", multiphase " + counts.multiphase + ").");
      renderAll();
    } catch (err) { toast("Import failed: " + err.message, true); }
  }

  var manualCounter = 0;
  function addManualStream() {
    manualCounter++;
    var s = { id: "M" + manualCounter, name: "Manual " + manualCounter,
              gasFrac: null, service: ACTIVE };
    STREAMS.push(s);
    CFG[s.id] = defaultCfg(s);
    renderAll();
  }

  function defaultCfg(s) {
    return {
      service: s.service,
      ref: DEFAULT_TRIM[s.service] || (META.trims[0] || ""),
      D1: 6, D2: 6, acceptDiff: s.service === "multiphase" ? 5 : 0.1,
      openMin: 0.2, openMax: 0.95, Fd: 0.7, fixedSize: "",
      P2: s.P1 != null ? round(s.P1 * 0.9, 4) : "",
      inp: buildInputs(s),
      result: null, busy: false,
    };
  }

  // Pull the required input values for a stream's service (blank if unknown).
  function buildInputs(s) {
    var req = META.required_inputs[s.service].concat(s.service === "liquid" ? ["mu"] : []);
    var o = {};
    req.forEach(function (k) {
      if (k === "P2") return;                 // handled separately as CFG.P2
      o[k] = (s[k] != null ? s[k] : "");
    });
    return o;
  }

  function round(v, d) { return v == null || isNaN(v) ? v : Number(Number(v).toFixed(d)); }

  // ---------- rendering ----------
  function renderAll() {
    var counts = { gas: 0, liquid: 0, multiphase: 0 };
    STREAMS.forEach(function (s) { counts[CFG[s.id].service]++; });
    ["gas", "liquid", "multiphase"].forEach(function (sv) {
      var el = document.getElementById("count-" + sv);
      if (el) el.textContent = counts[sv];
    });
    document.getElementById("empty").classList.toggle("hidden", STREAMS.length > 0);
    document.getElementById("workspace").classList.toggle("hidden", STREAMS.length === 0);

    var panel = document.getElementById("panel");
    var list = STREAMS.filter(function (s) { return CFG[s.id].service === ACTIVE; });
    if (!list.length) { panel.innerHTML = "<div class='hint'>No " + ACTIVE + " streams. Add one manually or import a file.</div>"; return; }
    panel.innerHTML = "";
    list.forEach(function (s) { panel.appendChild(card(s)); });
  }

  function card(s) {
    var cfg = CFG[s.id];
    var el = document.createElement("div");
    el.className = "card svc-" + cfg.service;
    el.dataset.id = s.id;

    var trimOpts = META.trims.map(function (t) {
      return "<option value='" + esc(t) + "'" + (t === cfg.ref ? " selected" : "") + ">" + esc(t) + "</option>";
    }).join("");

    // process input fields (required by service), each editable
    var fields = Object.keys(cfg.inp).map(function (key) {
      var label = (META.labels[key] || key);
      return "<label class='fld'><span>" + esc(label) + "</span>" +
        "<input type='number' step='any' data-fld='" + esc(key) + "' value='" + esc(cfg.inp[key]) + "'></label>";
    }).join("");

    el.innerHTML =
      "<div class='card-head'>" +
        "<div class='tag'><span class='dot " + cfg.service + "'></span><b>" + esc(s.name) + "</b>" +
          (s.gasFrac != null ? "<span class='badge'>gas vol " + UI.pct(s.gasFrac, 1) + "</span>" : "") +
        "</div>" +
        "<div class='head-right'>" +
          "<select data-role='service' title='Service'>" +
            ["gas", "liquid", "multiphase"].map(function (v) {
              return "<option value='" + v + "'" + (v === cfg.service ? " selected" : "") + ">" + v + "</option>";
            }).join("") +
          "</select>" +
          "<button class='calc' data-role='calc'>" + (cfg.busy ? "Calculating…" : "Calculate") + "</button>" +
        "</div>" +
      "</div>" +
      "<div class='card-body'>" +
        "<div class='block'><h4>Process inputs</h4><div class='grid'>" + fields +
          "<label class='fld'><span>Outlet pressure P2 (bara)</span><input type='number' step='any' data-role='P2' value='" + esc(cfg.P2) + "'></label>" +
        "</div></div>" +
        "<div class='block'><h4>Valve selection</h4><div class='grid vgrid'>" +
          "<label class='fld wide'><span>Trim reference</span><select data-role='ref'>" + trimOpts + "</select></label>" +
          numFld("Upstream D1 (in)", "D1", cfg.D1) + numFld("Downstream D2 (in)", "D2", cfg.D2) +
          numFld("Accept Cv diff", "acceptDiff", cfg.acceptDiff) +
          numFld("%Open min", "openMin", cfg.openMin) + numFld("%Open max", "openMax", cfg.openMax) +
          numFld("Fd (liquid/2-phase)", "Fd", cfg.Fd) +
          "<label class='fld'><span>Fixed size (blank=auto)</span><input type='number' step='any' data-role='fixedSize' value='" + esc(cfg.fixedSize) + "'></label>" +
        "</div></div>" +
        "<div class='result' data-role='result'>" + (cfg.result ? ResultsView.render(cfg.result) : "<div class='muted'>Press Calculate to size this stream.</div>") + "</div>" +
      "</div>";
    return el;
  }

  function numFld(label, role, val) {
    return "<label class='fld'><span>" + esc(label) + "</span><input type='number' step='any' data-role='" + role + "' value='" + esc(val) + "'></label>";
  }

  // ---------- events ----------
  function onClick(e) {
    var card = e.target.closest(".card"); if (!card) return;
    var s = STREAMS.find(function (x) { return x.id === card.dataset.id; }); if (!s) return;
    var cfg = CFG[s.id];
    var role = e.target.getAttribute("data-role");
    if (role === "calc") { runStream(s); }
  }

  // Capture edits (event delegation via 'input' on the panel).
  document.addEventListener("input", function (e) {
    var card = e.target.closest(".card"); if (!card) return;
    var s = STREAMS.find(function (x) { return x.id === card.dataset.id; }); if (!s) return;
    var cfg = CFG[s.id];
    var fld = e.target.getAttribute("data-fld");
    var role = e.target.getAttribute("data-role");
    if (fld) { cfg.inp[fld] = e.target.value; return; }
    if (role === "service") {
      cfg.service = e.target.value; cfg.ref = DEFAULT_TRIM[cfg.service] || cfg.ref;
      cfg.inp = buildInputs(Object.assign({}, s, { service: cfg.service })); cfg.result = null;
      renderAll(); return;
    }
    if (role === "ref") { cfg.ref = e.target.value; return; }
    if (["D1", "D2", "acceptDiff", "openMin", "openMax", "Fd", "fixedSize", "P2"].indexOf(role) >= 0) {
      cfg[role] = e.target.value; return;
    }
  });

  // ---------- calculate ----------
  async function runStream(s) {
    var cfg = CFG[s.id];
    var inputs = {};
    Object.keys(cfg.inp).forEach(function (k) {
      var v = parseFloat(cfg.inp[k]); if (!isNaN(v)) inputs[k] = v;
    });
    inputs.P2 = parseFloat(cfg.P2);
    var payload = {
      service: cfg.service,
      ref: cfg.ref,
      inputs: inputs,
      options: {
        D1: parseFloat(cfg.D1), D2: parseFloat(cfg.D2),
        acceptDiff: parseFloat(cfg.acceptDiff),
        openMin: parseFloat(cfg.openMin), openMax: parseFloat(cfg.openMax),
        Fd: parseFloat(cfg.Fd),
        fixedSize: cfg.fixedSize === "" ? null : parseFloat(cfg.fixedSize),
        step: 0.05,
      },
    };
    cfg.busy = true; renderAll();
    try {
      cfg.result = await ApiClient.calculate(payload);
      toast(cfg.result.found ? ("Sized " + esc(s.name) + " → " + cfg.result.selected.d + "\"") :
                               ("No compliant valve for " + esc(s.name)), !cfg.result.found);
    } catch (err) {
      cfg.result = null; toast("Calculation failed: " + err.message, true);
    } finally {
      cfg.busy = false; renderAll();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
