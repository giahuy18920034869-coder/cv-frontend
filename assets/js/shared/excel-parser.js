// excel-parser.js -- Thin wrapper around SheetJS (loaded via CDN in index.html).
// Reads the first worksheet of an uploaded workbook into a 2-D array of cells.
// This is pure data reading; it contains no sizing formulas.

function readFirstSheet(file) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onerror = function () { reject(new Error("Could not read file")); };
    reader.onload = function (e) {
      try {
        var wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
        var ws = wb.Sheets[wb.SheetNames[0]];
        // header:1 => rows as arrays; defval:null keeps empty cells aligned.
        var rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
        resolve(rows);
      } catch (err) { reject(err); }
    };
    reader.readAsArrayBuffer(file);
  });
}

window.ExcelParser = { readFirstSheet: readFirstSheet };
