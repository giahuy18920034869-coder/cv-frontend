// results-view.js -- Render a /calculate response into HTML.
// Emphasises the requested outputs: the FLOW CONDITION and ALL candidate Cv values.

(function () {
  var esc = UI.esc, fmt = UI.fmt, pct = UI.pct;

  // Friendly labels for the cv_values keys returned by the backend.
  var CV_LABELS = {
    Cv: "Cv (gas)",
    Cv_non_vaporizing: "Cv, non-vaporizing (normal)",
    Cv_vaporizing: "Cv, vaporizing (choked)",
    Cv_subcritical: "Cv, sub-critical (liquid & gas)",
    Cv_liquid_choked: "Cv, liquid choked",
    Cv_gas_choked: "Cv, gas choked",
    Cv_both_choked: "Cv, both choked",
  };

  // Table of every candidate Cv value; highlight the one that was selected.
  function cvValuesTable(cvValues, selectedLabel) {
    if (!cvValues) return "";
    var rows = Object.keys(cvValues).map(function (key) {
      var isSel = key === selectedLabel;
      return "<tr class='" + (isSel ? "sel" : "") + "'>" +
        "<td>" + esc(CV_LABELS[key] || key) + "</td>" +
        "<td class='num'>" + fmt(cvValues[key], 3) + "</td>" +
        "<td>" + (isSel ? "<span class='pill y'>selected</span>" : "reference") + "</td>" +
        "</tr>";
    }).join("");
    return "<table class='dt'><thead><tr><th>Flow condition Cv</th><th>Value</th><th>Role</th></tr></thead>" +
           "<tbody>" + rows + "</tbody></table>";
  }

  // Grouped table of every trim option (all sizes), compliant flag + per-row export.
  function optionsTable(allOptions, selected) {
    if (!allOptions || !allOptions.length) return "<div class='hint'>No trim options within the line size.</div>";
    var selKey = selected ? (selected.d + "|" + selected.cv100 + "|" + selected.orifice) : "";
    var bySize = {};
    allOptions.forEach(function (o) { (bySize[o.d] = bySize[o.d] || []).push(o); });
    var body = "";
    Object.keys(bySize).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
      var rows = bySize[d].sort(function (a, b) { return a.cv100 - b.cv100; });
      body += "<tr class='grp'><td colspan='7'>" + d + "\" body — " + rows.length + " rated-Cv option(s)</td></tr>";
      rows.forEach(function (o) {
        var isSel = (o.d + "|" + o.cv100 + "|" + o.orifice) === selKey;
        body += "<tr class='" + (isSel ? "sel" : "") + "'>" +
          "<td>" + o.d + "\"</td><td>" + (o.orifice == null ? "—" : o.orifice) + "</td>" +
          "<td class='num'>" + fmt(o.cv100, 1) + "</td><td class='num'>" + fmt(o.cvCalc, 2) + "</td>" +
          "<td class='num'>" + fmt(o.travelPct, 1) + "%</td><td class='num'>" + pct(o.open, 1) + "</td>" +
          "<td>" + (o.compliant ? "<span class='pill y'>yes</span>" : "<span class='pill n'>no</span>") + "</td></tr>";
      });
    });
    return "<table class='dt'><thead><tr><th>Size</th><th>Orifice</th><th>Rated Cv100</th>" +
      "<th>Req Cv</th><th>Travel</th><th>%Open</th><th>Compliant</th></tr></thead><tbody>" + body + "</tbody></table>";
  }

  function render(resp) {
    if (!resp.found) {
      return "<div class='verdict warn'><span class='v-ic'>!</span><div>" +
        "<b>No compliant valve found</b><small>Widen %Open, raise Accept Cv diff, or pick a higher-capacity trim.</small>" +
        "</div></div>" + optionsTable(resp.allOptions, null);
    }
    var s = resp.selected;
    return "" +
      "<div class='verdict ok'><span class='v-ic'>&#10003;</span><div>" +
        "<b>" + s.d + "\" · " + esc(resp.ref) + "</b>" +
        "<small>" + esc(resp.service) + " · flow condition: <b>" + esc(resp.flowCondition) + "</b></small>" +
      "</div></div>" +

      "<div class='kv'>" +
        kv("Selected body", s.d + "\"") +
        kv("Rated Cv100", fmt(s.cv100, 1)) +
        kv("Required Cv", fmt(s.cvCalc, 2)) +
        kv("Travel", fmt(s.travelPct, 1) + "%") +
        kv("%Open", pct(s.open, 1)) +
        kv("Convergence Δ", fmt(s.diff, 3)) +
      "</div>" +

      "<h4>Flow condition &amp; all calculated Cv values</h4>" +
      "<p class='muted'>The iteration converged Cv_initial to <b>" + esc(CV_LABELS[s.selectedCvLabel] || s.selectedCvLabel) +
      "</b> because the operating point is <b>" + esc(resp.flowCondition) + "</b>. " +
      "The other value(s) are shown for reference if the flow state changes.</p>" +
      "<div class='tablewrap'>" + cvValuesTable(s.cvValues, s.selectedCvLabel) + "</div>" +

      "<details class='cands' open><summary>All rated-Cv options (" + resp.compliantCount + " compliant)</summary>" +
      "<div class='tablewrap'>" + optionsTable(resp.allOptions, s) + "</div></details>";
  }

  function kv(k, v) { return "<div><span>" + esc(k) + "</span><b>" + v + "</b></div>"; }

  window.ResultsView = { render: render };
})();
