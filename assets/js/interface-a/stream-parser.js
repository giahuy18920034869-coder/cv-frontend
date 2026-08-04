// stream-parser.js -- Turn an Aspen/HYSYS-style HMB export into stream objects
// and CLASSIFY each stream into gas / liquid / multiphase.
//
// Classification rule (same as the reference tool):
//   gasFrac = Vapour actual-volume-flow / Overall actual-volume-flow
//     gasFrac >= 0.95            -> "gas"
//     0.05 < gasFrac < 0.95      -> "multiphase"
//     gasFrac <= 0.05 (or none)  -> "liquid"
//
// The export lists property rows down column A/B (Phase | Property) and one stream
// per column from column E onward. We build a lookup of {"Phase|Property": rowIndex}
// keeping the FIRST occurrence (important: pressure appears as kPa then bar_g).

function buildRowMap(rows) {
  var map = {};
  for (var r = 0; r < rows.length; r++) {
    var a = rows[r][0], b = rows[r][1];
    if (b != null) {
      var key = (a != null ? String(a).trim() : "") + "|" + String(b).trim();
      if (!(key in map)) map[key] = r;   // keep first occurrence
    }
  }
  return map;
}

function rowFor(map, phase, prop) {
  var want = (phase + "|" + prop).toLowerCase();
  var keys = Object.keys(map);
  var k = keys.find(function (kk) { return kk.toLowerCase() === want; });
  if (k) return map[k];
  var wp = prop.toLowerCase();
  k = keys.find(function (kk) {
    var parts = kk.toLowerCase().split("|");
    return parts[0] === phase.toLowerCase() && parts[1] &&
           (parts[1].indexOf(wp) === 0 || wp.indexOf(parts[1]) === 0);
  });
  return k ? map[k] : null;
}

function num(v) {
  if (v == null || v === "") return null;
  var f = parseFloat(v);
  return isFinite(f) ? f : null;
}

function parseStreams(rows) {
  var map = buildRowMap(rows);
  var R = {
    press:  rowFor(map, "Overall", "Pressure"),          // first = kPa
    temp:   rowFor(map, "Overall", "Temperature"),
    ovAV:   rowFor(map, "Overall", "Actual Volume Flow"),
    vAV:    rowFor(map, "Vapour", "Actual Volume Flow"),
    vMass:  rowFor(map, "Vapour", "Mass Flow"),
    vMW:    rowFor(map, "Vapour", "Molecular Weight"),
    vZ:     rowFor(map, "Vapour", "Z Factor"),
    vGamma: rowFor(map, "Vapour", "Cp/Cv"),
    lRho:   rowFor(map, "Combined Liquid", "Mass Density"),
    lVisc:  rowFor(map, "Combined Liquid", "Viscosity"),
    lAV:    rowFor(map, "Combined Liquid", "Actual Volume Flow"),
    lMass:  rowFor(map, "Combined Liquid", "Mass Flow"),
    name0:  0,   // stream name is usually on row 0 (fallback row 3)
    name3:  3,
  };

  var streams = [];
  // Streams occupy columns E (index 4) onward.
  var maxCols = 0;
  rows.forEach(function (r) { if (r.length > maxCols) maxCols = r.length; });

  for (var c = 4; c < maxCols; c++) {
    var name = rows[R.name0] && rows[R.name0][c];
    if (name == null) name = rows[R.name3] && rows[R.name3][c];
    if (name == null || String(name).trim() === "") continue;

    var get = function (rowIdx) {
      return rowIdx == null ? null : num(rows[rowIdx] ? rows[rowIdx][c] : null);
    };

    var ovAV = get(R.ovAV), vAV = get(R.vAV);
    if (ovAV == null && vAV == null) continue;   // not a real stream column

    var gasFrac = (ovAV && ovAV > 0) ? (vAV || 0) / ovAV : 0;
    var service = gasFrac >= 0.95 ? "gas" : (gasFrac > 0.05 ? "multiphase" : "liquid");

    var P_kPa = get(R.press);
    streams.push({
      id: "S" + c,
      name: String(name).trim(),
      gasFrac: gasFrac,
      service: service,
      // process values (units aligned to the backend contract):
      P1: P_kPa != null ? P_kPa / 100 : null,      // kPa -> bara
      T_C: get(R.temp),
      // gas
      w: get(R.vMass), Z: get(R.vZ), M: get(R.vMW), gamma: get(R.vGamma),
      // liquid
      rho: get(R.lRho), mu: get(R.lVisc), qactual: get(R.lAV),
      // multiphase (gas + liquid)
      wg: get(R.vMass), Mg: get(R.vMW), wf: get(R.lMass), rhoF: get(R.lRho),
    });
  }
  return streams;
}

window.StreamParser = { parseStreams: parseStreams };
