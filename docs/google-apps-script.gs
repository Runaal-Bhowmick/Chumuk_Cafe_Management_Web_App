/**
 * Chumuk Cafe — 2-Workbook Sync, Month-End Archiver & Sales Ledger (Google Apps Script)
 * Script Version: Sync v15 (GSheet-Only upiVpa in AppConfig for Customer E-Bill Pay Now & Dynamic UPI QR Code; preserves v14 Physical GSheet Row Deletion, Password-Protected Danger Zone, GSheet-Only Passwords & CHMK IDs)
 *
 * Workbook 1 (THIS Spreadsheet — Live Operations & Current Month Daily Sales):
 * - SalesLedger: Current month's completed sales (powers Daily/Weekly Analytics & Order History).
 *                Archived to Workbook 2 and wiped clean automatically when the month ends.
 * - LiveOrders: Today's active Pending + Completed orders synced across all devices (reset at 12:00 AM).
 * - UnpaidCredits: Multi-day pay-later customer credit entries (CHMK-UC-001 per unique individual; persists across resets until cleared).
 * - MidnightArchive: Safety archive of any unpaid Pending orders cleared at 12:00 AM.
 * - MenuItems: Shared cafe menu (CHMK-MENU-ID-001... synced & auto-reindexed across all devices).
 * - FavouriteCustomers: Regular customers (CHMK-FAV-001...).
 * - AppConfig: Shared cafe settings, menu categories, continuous Order ID sequence, Workbook 2 ID, social/preview/shortener keys, user login credentials, and reset dates.
 *
 * Workbook 2 (Archive Spreadsheet — Monthly & Yearly History):
 * - Automatically receives finished-month tabs named e.g. "Dec 2026", "Jan 2027".
 * - Powers Monthly and Yearly views in Analytics.
 *
 * Setup & Updating (Sync v15):
 * 1. Create Workbook 1 & Workbook 2 in the same Google account.
 * 2. In Workbook 1 -> Extensions -> Apps Script -> paste this entire script into Code.gs -> Save.
 * 3. First time: Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 *    When updating to Sync v15: Deploy -> Manage deployments -> Edit (pencil) -> Version: New version -> Deploy.
 *    Approve Google's permission prompt so Workbook 1 can write to Workbook 2.
 * 4. Existing entries in Workbook 1 & Workbook 2 migrate automatically on first sync (or run Settings -> Update Existing Workbook Entries).
 */

var SHEETS = {
  SALES: "SalesLedger",
  LIVE_ORDERS: "LiveOrders",
  CREDITS: "UnpaidCredits",
  MIDNIGHT_ARCHIVE: "MidnightArchive",
  MENU: "MenuItems",
  FAVOURITES: "FavouriteCustomers",
  CONFIG: "AppConfig",
};

var SALES_HEADERS = [
  "Timestamp",
  "Order ID",
  "Customer Name",
  "WhatsApp Number",
  "Payment Method",
  "Itemized List",
  "Quantities",
  "Subtotal",
  "GST",
  "Grand Total",
  "Items JSON",
  "Notes",
];

var LIVE_ORDER_HEADERS = [
  "Order ID",
  "Business Date",
  "Order Number",
  "Order Sequence",
  "Customer Name",
  "WhatsApp Number",
  "Payment Method",
  "Items JSON",
  "Subtotal",
  "GST Rate",
  "GST Amount",
  "Total",
  "Status",
  "Created At",
  "Completed At",
  "Updated At",
  "Notes",
];

var CREDIT_HEADERS = [
  "Credit ID",
  "Business Date",
  "Order ID",
  "Order Sequence",
  "Customer Name",
  "WhatsApp Number",
  "Items JSON",
  "Subtotal",
  "GST Rate",
  "GST Amount",
  "Total",
  "Created At",
  "Updated At",
  "Status",
  "Notes",
];

var ARCHIVE_HEADERS = [
  "Archived At",
  "Business Date",
  "Order ID",
  "Order Number",
  "Customer Name",
  "WhatsApp Number",
  "Payment Method",
  "Items JSON",
  "Subtotal",
  "GST Amount",
  "Total",
  "Notes",
];

var MENU_HEADERS = [
  "ID",
  "Name",
  "Description",
  "Price",
  "Available",
  "Is Frequent",
  "Created At",
  "Updated At",
  "Deleted",
  "Category",
];

var FAVOURITES_HEADERS = [
  "ID",
  "Name",
  "WhatsApp Number",
  "Created At",
  "Updated At",
  "Deleted",
];

var CONFIG_HEADERS = ["Key", "Value"];

var MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function getSheetTimezone_() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss && typeof ss.getSpreadsheetTimeZone === "function") {
      return ss.getSpreadsheetTimeZone() || "Asia/Kolkata";
    }
  } catch (_err) {
    // ignore
  }
  return "Asia/Kolkata";
}

function padNum_(n, width) {
  var safe = Math.max(1, parseInt(n, 10) || 1);
  var s = String(safe);
  while (s.length < width) s = "0" + s;
  return s;
}

function extractSequenceNumber_(val) {
  if (typeof val === "number") {
    return isFinite(val) && val > 0 ? Math.floor(val) : 0;
  }
  var s = String(val === undefined || val === null ? "" : val).trim();
  if (!s) return 0;
  var m = s.match(/(\d+)$/);
  if (!m) return 0;
  var parsed = parseInt(m[1], 10);
  return isNaN(parsed) || parsed <= 0 ? 0 : parsed;
}

function parseFlexibleDate_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val;
  }
  if (typeof val === "number" && isFinite(val) && val > 30000 && val < 90000) {
    var wholeDays = Math.floor(val);
    var fracDayMs = Math.round((val - wholeDays) * 86400 * 1000);
    return new Date((wholeDays - 25569) * 86400 * 1000 + fracDayMs);
  }
  var s = String(val === undefined || val === null ? "" : val).trim();
  if (!s) return null;

  var dm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*[-–]\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (dm) {
    var day = parseInt(dm[1], 10);
    var month = parseInt(dm[2], 10) - 1;
    var rawYear = parseInt(dm[3], 10);
    var year = rawYear < 100 ? 2000 + rawYear : rawYear;
    var hh = dm[4] ? parseInt(dm[4], 10) : 12;
    var mm = dm[5] ? parseInt(dm[5], 10) : 0;
    var ss = dm[6] ? parseInt(dm[6], 10) : 0;
    return new Date(year, month, day, hh, mm, ss);
  }

  var ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10), 12, 0, 0);
  }

  if (/^\d{5}(\.\d+)?$/.test(s)) {
    return parseFlexibleDate_(Number(s));
  }

  var d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatDateKeyInSheetTz_(dateObj) {
  if (typeof Utilities !== "undefined" && Utilities.formatDate) {
    return Utilities.formatDate(dateObj, getSheetTimezone_(), "yyyy-MM-dd");
  }
  var m = dateObj.getMonth() + 1;
  var d = dateObj.getDate();
  return dateObj.getFullYear() + "-" + (m < 10 ? "0" + m : String(m)) + "-" + (d < 10 ? "0" + d : String(d));
}

function formatSheetTimestamp_(val) {
  var d = parseFlexibleDate_(val) || new Date();
  if (typeof Utilities !== "undefined" && Utilities.formatDate) {
    return Utilities.formatDate(d, getSheetTimezone_(), "dd/MM/yy - HH:mm");
  }
  var dd = d.getDate() < 10 ? "0" + d.getDate() : String(d.getDate());
  var mm = d.getMonth() + 1 < 10 ? "0" + (d.getMonth() + 1) : String(d.getMonth() + 1);
  var yy = String(d.getFullYear()).slice(-2);
  var hh = d.getHours() < 10 ? "0" + d.getHours() : String(d.getHours());
  var mi = d.getMinutes() < 10 ? "0" + d.getMinutes() : String(d.getMinutes());
  return dd + "/" + mm + "/" + yy + " - " + hh + ":" + mi;
}

function formatDdMmYy_(val) {
  if (typeof val === "string") {
    var s = val.trim();
    var ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) return ymd[3] + ymd[2] + ymd[1].slice(-2);
    var dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (dmy) {
      var dStr = dmy[1].length === 1 ? "0" + dmy[1] : dmy[1];
      var mStr = dmy[2].length === 1 ? "0" + dmy[2] : dmy[2];
      var yStr = dmy[3].length === 4 ? dmy[3].slice(-2) : (dmy[3].length === 1 ? "0" + dmy[3] : dmy[3]);
      return dStr + mStr + yStr;
    }
    var chmk = s.match(/^CHMK-(\d{6})-\d+/i);
    if (chmk) return chmk[1];
  }
  var d = parseFlexibleDate_(val) || new Date();
  if (typeof Utilities !== "undefined" && Utilities.formatDate) {
    return Utilities.formatDate(d, getSheetTimezone_(), "ddMMyy");
  }
  var dd = d.getDate() < 10 ? "0" + d.getDate() : String(d.getDate());
  var mm = d.getMonth() + 1 < 10 ? "0" + (d.getMonth() + 1) : String(d.getMonth() + 1);
  var yy = String(d.getFullYear()).slice(-2);
  return dd + mm + yy;
}

function formatPaddedOrderNumber_(seq, dateOrIso) {
  return "CHMK-" + formatDdMmYy_(dateOrIso) + "-" + padNum_(seq, 6);
}

function formatMenuItemId_(seq) {
  return "CHMK-MENU-ID-" + padNum_(seq, 3);
}

function formatFavCustomerId_(seq) {
  return "CHMK-FAV-" + padNum_(seq, 3);
}

function formatUnpaidCreditId_(seq) {
  return "CHMK-UC-" + padNum_(seq, 3);
}

function normalizePhoneMatchKey_(rawPhone, fallbackName) {
  var digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  if (digits) return digits;
  return "name:" + String(fallbackName || "").trim().toLowerCase();
}

function getOrCreateSheetInBook_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    var hdrRange = sheet.getRange(1, 1, 1, headers.length);
    if (typeof hdrRange.setFontWeight === "function") hdrRange.setFontWeight("bold");
    if (typeof sheet.setFrozenRows === "function") sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headers.length) {
    for (var c = sheet.getLastColumn() + 1; c <= headers.length; c++) {
      var cell = sheet.getRange(1, c);
      cell.setValue(headers[c - 1]);
      if (typeof cell.setFontWeight === "function") cell.setFontWeight("bold");
    }
  }
  return sheet;
}

function deleteSheetRowSafely_(sheet, rowIndex, colCount) {
  if (!sheet || rowIndex <= 1) return;
  var lastRow = sheet.getLastRow();
  var maxRows = typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : lastRow + 10;
  // With frozen header row 1, Google Sheets refuses to delete the last remaining non-frozen row
  if (lastRow <= 2 && maxRows <= 2) {
    sheet.getRange(2, 1, 1, colCount).clearContent();
    return;
  }
  if (typeof sheet.deleteRow === "function") {
    try {
      sheet.deleteRow(rowIndex);
      return;
    } catch (_delErr) {
      // fall through to clearContent if constraint prevents deleteRow
    }
  }
  sheet.getRange(rowIndex, 1, 1, colCount).clearContent();
}

function deleteSheetTrailingRows_(sheet, activeCount, colCount) {
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  var targetRows = activeCount + 1;
  if (lastRow <= targetRows) return;
  sheet.getRange(targetRows + 1, 1, lastRow - targetRows, colCount).clearContent();
  var maxRows = typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : lastRow + 10;
  var keepMinRows = Math.max(2, targetRows);
  var deletable = lastRow - keepMinRows;
  if (deletable > 0 && maxRows > keepMinRows && typeof sheet.deleteRows === "function") {
    try {
      sheet.deleteRows(keepMinRows + 1, deletable);
    } catch (_err) {
      // ignore frozen-row constraint edge cases
    }
  }
}

function readDeletedMap_(rawJson, maxAgeMs) {
  var out = {};
  if (!rawJson) return out;
  try {
    var parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed === "object") {
      var now = Date.now();
      for (var k in parsed) {
        if (!Object.prototype.hasOwnProperty.call(parsed, k)) continue;
        var ts = String(parsed[k] || "");
        var ms = ts ? new Date(ts).getTime() : now;
        if (!maxAgeMs || isNaN(ms) || now - ms <= maxAgeMs) {
          out[k] = ts;
        }
      }
    }
  } catch (_err) {
    // ignore invalid json
  }
  return out;
}

function recordDeletedId_(cfgKey, rawJson, entityId, updatedAtIso, maxAgeMs) {
  var map = readDeletedMap_(rawJson, maxAgeMs);
  map[String(entityId)] = String(updatedAtIso || new Date().toISOString());
  var updates = {};
  updates[cfgKey] = JSON.stringify(map);
  writeConfigMap_(updates);
  return map;
}

function clearSheetDataRows_(sheetName, headers) {
  var sheet = getOrCreateSheet_(sheetName, headers);
  deleteSheetTrailingRows_(sheet, 0, Math.max(headers.length, sheet.getLastColumn ? sheet.getLastColumn() : headers.length));
  return sheet;
}

function getOrCreateSheet_(name, headers) {
  return getOrCreateSheetInBook_(SpreadsheetApp.getActiveSpreadsheet(), name, headers);
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function extractSpreadsheetId_(rawInput) {
  var s = String(rawInput || "").trim();
  if (!s) return "";
  var match = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return s;
}

function decodeSerialDateKey_(num) {
  if (!isFinite(num) || num < 30000 || num > 90000) return "";
  var days = Math.floor(num);
  var d = new Date((days - 25569) * 86400 * 1000 + 12 * 3600 * 1000);
  if (isNaN(d.getTime())) return "";
  var y = d.getUTCFullYear();
  var m = d.getUTCMonth() + 1;
  var day = d.getUTCDate();
  return y + "-" + (m < 10 ? "0" + m : String(m)) + "-" + (day < 10 ? "0" + day : String(day));
}

function normalizeDateKey_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return formatDateKeyInSheetTz_(val);
  }
  if (typeof val === "number") {
    return decodeSerialDateKey_(val);
  }
  var s = String(val || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    return decodeSerialDateKey_(Number(s));
  }
  var dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*[-–]|$)/);
  if (dmy) {
    var yr = parseInt(dmy[3], 10);
    if (yr < 100) yr += 2000;
    var mn = dmy[2].length === 1 ? "0" + dmy[2] : dmy[2];
    var dy = dmy[1].length === 1 ? "0" + dmy[1] : dmy[1];
    return yr + "-" + mn + "-" + dy;
  }
  var chmk = s.match(/^CHMK-(\d{2})(\d{2})(\d{2})-\d+/i);
  if (chmk) {
    return "20" + chmk[3] + "-" + chmk[2] + "-" + chmk[1];
  }
  var parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
      return s.slice(0, 10);
    }
    return formatDateKeyInSheetTz_(parsed);
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  return "";
}

function normalizeIsoString_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toISOString();
  }
  var s = String(val || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
  var parsed = parseFlexibleDate_(s);
  if (parsed && !isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return s;
}

function normalizeOrderNumber_(val, seqFallback, dateOrIso) {
  var raw = String(val === undefined || val === null ? "" : val).trim();
  if (/^CHMK-\d{6}-\d{6,}$/i.test(raw)) return raw.toUpperCase();
  var n = extractSequenceNumber_(raw);
  if (!n && seqFallback) n = extractSequenceNumber_(seqFallback);
  if (n > 0) return formatPaddedOrderNumber_(n, dateOrIso);
  return raw;
}

function getMonthKeyFromDateValue_(val) {
  var dk = normalizeDateKey_(val);
  if (dk) return dk.slice(0, 7);
  var s = String(val || "").trim();
  if (/^\d{4}-\d{2}/.test(s)) {
    return s.slice(0, 7);
  }
  return "";
}

function formatArchiveTabName_(monthKey) {
  var parts = String(monthKey || "").split("-");
  if (parts.length !== 2) return String(monthKey || "Archive");
  var year = parts[0];
  var monthIdx = parseInt(parts[1], 10) - 1;
  var label = MONTH_NAMES[monthIdx] || parts[1];
  return label + " " + year;
}

function styleRange_(sheet, startRow, numRows, cols, options) {
  if (!sheet || typeof sheet.getRange !== "function" || numRows <= 0) return;
  if (options && Array.isArray(options.textCols)) {
    for (var t = 0; t < options.textCols.length; t++) {
      var tc = options.textCols[t];
      var tr = sheet.getRange(startRow, tc, numRows, 1);
      if (typeof tr.setNumberFormat === "function") tr.setNumberFormat("@");
    }
  }
  if (options && Array.isArray(options.intCols)) {
    for (var ic = 0; ic < options.intCols.length; ic++) {
      var nCol = options.intCols[ic];
      var nr = sheet.getRange(startRow, nCol, numRows, 1);
      if (typeof nr.setNumberFormat === "function") nr.setNumberFormat("0");
    }
  }
  if (options && Array.isArray(options.centerCols)) {
    for (var c = 0; c < options.centerCols.length; c++) {
      var cc = options.centerCols[c];
      var cr = sheet.getRange(startRow, cc, numRows, 1);
      if (typeof cr.setHorizontalAlignment === "function") cr.setHorizontalAlignment("center");
    }
  }
  if (options && Array.isArray(options.wrapCols)) {
    for (var w = 0; w < options.wrapCols.length; w++) {
      var wc = options.wrapCols[w];
      var wr = sheet.getRange(startRow, wc, numRows, 1);
      if (typeof wr.setWrapStrategy === "function" && typeof SpreadsheetApp !== "undefined" && SpreadsheetApp.WrapStrategy) {
        wr.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
      } else if (typeof wr.setWrap === "function") {
        wr.setWrap(true);
      }
    }
  }
  if (cols && typeof sheet.getRange === "function") {
    var hdr = sheet.getRange(1, 1, 1, cols);
    if (typeof hdr.setFontWeight === "function") hdr.setFontWeight("bold");
    if (options && Array.isArray(options.centerCols)) {
      for (var hc = 0; hc < options.centerCols.length; hc++) {
        var hCell = sheet.getRange(1, options.centerCols[hc], 1, 1);
        if (typeof hCell.setHorizontalAlignment === "function") hCell.setHorizontalAlignment("center");
      }
    }
  }
}

function applySalesSheetFormatting_(sheet, startRow, numRows) {
  styleRange_(sheet, startRow, numRows, SALES_HEADERS.length, {
    textCols: [1, 2, 4],
    intCols: [7],
    centerCols: [1, 2, 4, 5, 7, 8, 9, 10],
    wrapCols: [6, 11, 12],
  });
}

function applyLiveOrderFormatting_(sheet, startRow, numRows) {
  styleRange_(sheet, startRow, numRows, LIVE_ORDER_HEADERS.length, {
    textCols: [1, 2, 3, 6, 14, 15],
    centerCols: [1, 2, 3, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15],
    wrapCols: [8, 17],
  });
}

function applyCreditFormatting_(sheet, startRow, numRows) {
  styleRange_(sheet, startRow, numRows, CREDIT_HEADERS.length, {
    textCols: [1, 2, 3, 6, 12],
    centerCols: [1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14],
    wrapCols: [7, 15],
  });
}

function applyArchiveFormatting_(sheet, startRow, numRows) {
  styleRange_(sheet, startRow, numRows, ARCHIVE_HEADERS.length, {
    textCols: [1, 2, 3, 4, 6],
    centerCols: [1, 2, 3, 4, 6, 7, 9, 10, 11],
    wrapCols: [8, 12],
  });
}

function applyMenuFormatting_(sheet, startRow, numRows) {
  styleRange_(sheet, startRow, numRows, MENU_HEADERS.length, {
    textCols: [1, 7],
    centerCols: [1, 4, 5, 6, 9, 10],
    wrapCols: [3],
  });
}

function applyFavFormatting_(sheet, startRow, numRows) {
  styleRange_(sheet, startRow, numRows, FAVOURITES_HEADERS.length, {
    textCols: [1, 3, 4],
    centerCols: [1, 3, 6],
  });
}

function readConfigMap_() {
  var sheet = getOrCreateSheet_(SHEETS.CONFIG, CONFIG_HEADERS);
  var lastRow = sheet.getLastRow();
  var map = {};
  if (lastRow <= 1) return map;
  var vals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < vals.length; i++) {
    var k = String(vals[i][0] || "").trim();
    if (!k) continue;
    var raw = vals[i][1];
    if (k === "lastResetDate") {
      map[k] = normalizeDateKey_(raw);
    } else if (k === "lastArchivedMonth") {
      map[k] = getMonthKeyFromDateValue_(raw);
    } else if (k === "configUpdatedAt") {
      map[k] = normalizeIsoString_(raw);
    } else {
      map[k] = String(raw === undefined || raw === null ? "" : raw);
    }
  }
  return map;
}

function writeConfigMap_(updates) {
  var sheet = getOrCreateSheet_(SHEETS.CONFIG, CONFIG_HEADERS);
  var lastRow = sheet.getLastRow();
  var rowIndexByKey = {};
  if (lastRow > 1) {
    var vals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < vals.length; i++) {
      var k = String(vals[i][0] || "").trim();
      if (k) rowIndexByKey[k] = i + 2;
    }
  }
  for (var key in updates) {
    if (!Object.prototype.hasOwnProperty.call(updates, key)) continue;
    var val = String(updates[key] === undefined || updates[key] === null ? "" : updates[key]);
    if (rowIndexByKey[key]) {
      var cell = sheet.getRange(rowIndexByKey[key], 2);
      if (typeof cell.setNumberFormat === "function") cell.setNumberFormat("@");
      cell.setValue(val);
    } else {
      sheet.appendRow([key, val]);
      var newRowIdx = sheet.getLastRow();
      var newCell = sheet.getRange(newRowIdx, 2);
      if (typeof newCell.setNumberFormat === "function") {
        newCell.setNumberFormat("@");
        newCell.setValue(val);
      }
    }
  }
}

function removeConfigKeys_(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return;
  var sheet = getOrCreateSheet_(SHEETS.CONFIG, CONFIG_HEADERS);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return;
  var targetSet = {};
  for (var i = 0; i < keys.length; i++) {
    targetSet[String(keys[i])] = true;
  }
  var vals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var r = vals.length - 1; r >= 0; r--) {
    var k = String(vals[r][0] || "").trim();
    if (k && targetSet[k]) {
      deleteSheetRowSafely_(sheet, r + 2, CONFIG_HEADERS.length);
    }
  }
}

function writeFormattedRow_(sheet, rowIndex, headersLen, rowValues, formatFn) {
  if (sheet && typeof sheet.getRange === "function") {
    if (typeof sheet.getMaxRows === "function" && rowIndex > sheet.getMaxRows()) {
      sheet.insertRowAfter(Math.max(1, rowIndex - 1));
    }
    if (formatFn) {
      formatFn(sheet, rowIndex, 1);
    }
    sheet.getRange(rowIndex, 1, 1, headersLen).setValues([rowValues]);
    return;
  }
  sheet.appendRow(rowValues);
}

function appendFormattedRow_(sheet, headersLen, rowValues, formatFn) {
  if (sheet && typeof sheet.getLastRow === "function" && typeof sheet.getRange === "function") {
    var nextRow = Math.max(2, sheet.getLastRow() + 1);
    writeFormattedRow_(sheet, nextRow, headersLen, rowValues, formatFn);
    return nextRow;
  }
  sheet.appendRow(rowValues);
  return 2;
}

function appendSalesLedgerIfMissing_(order) {
  if (!order) return false;
  var hasRawOrderId = Boolean(
    String(order.orderNumber || order.id || "").trim() || Number(order.orderSequence || 0) > 0
  );
  var hasItemsOrCustomer = Boolean(
    (Array.isArray(order.items) && order.items.length > 0) ||
      String(order.customerName || "").trim() ||
      String(order.itemizedList || "").trim()
  );
  if (!hasRawOrderId && !hasItemsOrCustomer) {
    return false;
  }
  var sheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
  var rawRefDate = order.businessDate || order.completedAt || order.timestamp || order.createdAt || new Date().toISOString();
  var orderId = normalizeOrderNumber_(order.orderNumber || order.id, order.orderSequence, rawRefDate);
  if (!orderId) return false;
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var existingCols = Math.max(SALES_HEADERS.length, sheet.getLastColumn ? sheet.getLastColumn() : SALES_HEADERS.length);
    var existing = sheet.getRange(2, 1, lastRow - 1, Math.min(14, existingCols)).getValues();
    var targetSeq = extractSequenceNumber_(orderId);
    for (var i = 0; i < existing.length; i++) {
      var rowOrderId = String(existing[i][1] || "");
      var legacyOrderId = existing[i].length >= 13 ? String(existing[i][12] || "") : "";
      if (
        (orderId && (rowOrderId === orderId || legacyOrderId === orderId)) ||
        (targetSeq > 0 && extractSequenceNumber_(rowOrderId) === targetSeq)
      ) {
        return false;
      }
    }
  }

  var items = Array.isArray(order.items) ? order.items : [];
  var itemizedParts = [];
  var totalQty = 0;
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    var qty = Number(it.quantity || 0);
    totalQty += qty;
    itemizedParts.push(String(it.name || "") + " (" + qty + ")");
  }
  if (totalQty === 0 && typeof order.quantities === "number") {
    totalQty = Number(order.quantities) || 0;
  }

  var rowData = [
    formatSheetTimestamp_(order.completedAt || order.timestamp || order.createdAt || new Date()),
    orderId,
    String(order.customerName || ""),
    String(order.whatsappNumber || ""),
    String(order.paymentMethod || ""),
    order.itemizedList || itemizedParts.join(", "),
    Number(totalQty),
    Number(order.subtotal || 0),
    Number(order.gstAmount !== undefined ? order.gstAmount : order.gst || 0),
    Number(order.total || 0),
    JSON.stringify(items),
    String(order.notes || ""),
  ];
  appendFormattedRow_(sheet, SALES_HEADERS.length, rowData, applySalesSheetFormatting_);
  return true;
}

function archiveCompletedMonthsIfNeeded_(currentBusinessDate, forceRun) {
  var dateStr = String(currentBusinessDate || "").trim();
  if (!/^\d{4}-\d{2}/.test(dateStr)) return { archivedCount: 0 };
  var currentMonthKey = dateStr.slice(0, 7);

  var cfg = readConfigMap_();
  var archiveBookId = extractSpreadsheetId_(cfg.archiveSpreadsheetInput || "");
  if (!archiveBookId) {
    return { archivedCount: 0, skippedNoWorkbook2: true };
  }

  if (!forceRun && cfg.lastArchivedMonth && cfg.lastArchivedMonth >= currentMonthKey) {
    return { archivedCount: 0 };
  }

  var salesSheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
  var lastRow = salesSheet.getLastRow();
  if (lastRow <= 1) {
    writeConfigMap_({ lastArchivedMonth: currentMonthKey });
    return { archivedCount: 0 };
  }

  var allRows = salesSheet.getRange(2, 1, lastRow - 1, SALES_HEADERS.length).getValues();
  var rowsToArchiveByMonth = {};
  var remainingCurrentMonthRows = [];
  var archivedCount = 0;

  for (var i = 0; i < allRows.length; i++) {
    var row = allRows[i];
    if (!row[0] && !row[1]) continue;
    var rowMonth = getMonthKeyFromDateValue_(row[0]);
    if (rowMonth && rowMonth < currentMonthKey) {
      if (!rowsToArchiveByMonth[rowMonth]) rowsToArchiveByMonth[rowMonth] = [];
      rowsToArchiveByMonth[rowMonth].push(row);
      archivedCount++;
    } else {
      remainingCurrentMonthRows.push(row);
    }
  }

  if (archivedCount === 0) {
    writeConfigMap_({ lastArchivedMonth: currentMonthKey });
    return { archivedCount: 0 };
  }

  var archiveBook = SpreadsheetApp.openById(archiveBookId);
  for (var monthKey in rowsToArchiveByMonth) {
    if (!Object.prototype.hasOwnProperty.call(rowsToArchiveByMonth, monthKey)) continue;
    var tabName = formatArchiveTabName_(monthKey);
    var targetSheet = getOrCreateSheetInBook_(archiveBook, tabName, SALES_HEADERS);
    var targetLastRow = targetSheet.getLastRow();
    var seenOrderIds = {};

    if (targetLastRow > 1) {
      var existingVals = targetSheet.getRange(2, 1, targetLastRow - 1, SALES_HEADERS.length).getValues();
      for (var k = 0; k < existingVals.length; k++) {
        var eid = String(existingVals[k][1] || "");
        if (eid) seenOrderIds[eid] = true;
      }
    }

    var batchToWrite = [];
    var monthRows = rowsToArchiveByMonth[monthKey];
    for (var r = 0; r < monthRows.length; r++) {
      var cand = monthRows[r].slice();
      var cid = String(cand[1] || "");
      if (cid && seenOrderIds[cid]) {
        continue;
      }
      if (cid) seenOrderIds[cid] = true;
      cand[0] = formatSheetTimestamp_(cand[0]);
      batchToWrite.push(cand);
    }

    if (batchToWrite.length > 0) {
      var startAt = targetLastRow + 1;
      applySalesSheetFormatting_(targetSheet, startAt, batchToWrite.length);
      targetSheet
        .getRange(startAt, 1, batchToWrite.length, SALES_HEADERS.length)
        .setValues(batchToWrite);
    }
  }

  salesSheet.getRange(2, 1, lastRow - 1, SALES_HEADERS.length).clearContent();
  if (remainingCurrentMonthRows.length > 0) {
    applySalesSheetFormatting_(salesSheet, 2, remainingCurrentMonthRows.length);
    salesSheet
      .getRange(2, 1, remainingCurrentMonthRows.length, SALES_HEADERS.length)
      .setValues(remainingCurrentMonthRows);
  }

  writeConfigMap_({ lastArchivedMonth: currentMonthKey });
  return { archivedCount: archivedCount };
}

function rowToLiveOrder_(r) {
  var parsedItems = [];
  try {
    parsedItems = JSON.parse(r[7] || "[]");
  } catch (_) {
    parsedItems = [];
  }
  var statusVal = String(r[12] || "pending");
  var bDate = normalizeDateKey_(r[1]);
  var createdIso = normalizeIsoString_(r[13]);
  var seq = Number(r[3] || 0) || extractSequenceNumber_(r[2] || r[0]);
  var ordNum = normalizeOrderNumber_(r[2] || r[0], seq, bDate || createdIso);
  return {
    id: ordNum || String(r[0] || ""),
    businessDate: bDate,
    orderNumber: ordNum,
    orderSequence: seq,
    customerName: String(r[4] || ""),
    whatsappNumber: String(r[5] || ""),
    paymentMethod: String(r[6] || "UPI"),
    items: parsedItems,
    subtotal: Number(r[8] || 0),
    gstRate: Number(r[9] || 0),
    gstAmount: Number(r[10] || 0),
    total: Number(r[11] || 0),
    status: statusVal,
    createdAt: createdIso,
    completedAt: normalizeIsoString_(r[14]) || undefined,
    updatedAt: normalizeIsoString_(r[15]),
    notes: String(r[16] || "") || undefined,
    deleted: statusVal === "deleted",
    sheetSyncStatus: "synced",
  };
}

function liveOrderToRow_(o) {
  var bDate = normalizeDateKey_(o.businessDate) || normalizeDateKey_(o.createdAt);
  var seq = Number(o.orderSequence || 0) || extractSequenceNumber_(o.orderNumber || o.id);
  var ordId = normalizeOrderNumber_(o.orderNumber || o.id, seq, bDate || o.createdAt);
  return [
    ordId,
    bDate,
    ordId,
    seq,
    String(o.customerName || ""),
    String(o.whatsappNumber || ""),
    String(o.paymentMethod || "UPI"),
    JSON.stringify(Array.isArray(o.items) ? o.items : []),
    Number(o.subtotal || 0),
    Number(o.gstRate || 0),
    Number(o.gstAmount || 0),
    Number(o.total || 0),
    String(o.status || "pending"),
    formatSheetTimestamp_(o.createdAt || new Date()),
    o.completedAt ? formatSheetTimestamp_(o.completedAt) : "",
    normalizeIsoString_(o.updatedAt) || new Date().toISOString(),
    String(o.notes || ""),
  ];
}

function writeLiveOrderRow_(sheet, rowIndex, rowValues) {
  writeFormattedRow_(sheet, rowIndex, LIVE_ORDER_HEADERS.length, rowValues, applyLiveOrderFormatting_);
}

function appendLiveOrderRow_(sheet, rowValues) {
  appendFormattedRow_(sheet, LIVE_ORDER_HEADERS.length, rowValues, applyLiveOrderFormatting_);
}

function rolloverIfNeeded_(clientBusinessDate) {
  var todayKey = normalizeDateKey_(clientBusinessDate);
  if (!todayKey) return readConfigMap_();

  var cfg = readConfigMap_();
  var lastResetDate = normalizeDateKey_(cfg.lastResetDate);

  if (!lastResetDate) {
    writeConfigMap_({ lastResetDate: todayKey });
    cfg.lastResetDate = todayKey;
    return cfg;
  }

  if (todayKey <= lastResetDate) {
    cfg.lastResetDate = lastResetDate;
    return cfg;
  }

  var liveSheet = getOrCreateSheet_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
  var lastRow = liveSheet.getLastRow();
  if (lastRow > 1) {
    var rows = liveSheet.getRange(2, 1, lastRow - 1, LIVE_ORDER_HEADERS.length).getValues();
    var keptRows = [];
    var archiveSheet = getOrCreateSheet_(SHEETS.MIDNIGHT_ARCHIVE, ARCHIVE_HEADERS);
    var nowStr = formatSheetTimestamp_(new Date());

    for (var i = 0; i < rows.length; i++) {
      var orderObj = rowToLiveOrder_(rows[i]);
      if (!orderObj.id) continue;
      if (orderObj.businessDate && orderObj.businessDate < todayKey) {
        if (orderObj.status === "completed") {
          appendSalesLedgerIfMissing_(orderObj);
        } else if (orderObj.status !== "deleted" && !orderObj.deleted) {
          appendFormattedRow_(
            archiveSheet,
            ARCHIVE_HEADERS.length,
            [
              nowStr,
              orderObj.businessDate,
              orderObj.orderNumber,
              orderObj.orderNumber,
              orderObj.customerName,
              orderObj.whatsappNumber,
              orderObj.paymentMethod,
              JSON.stringify(orderObj.items || []),
              orderObj.subtotal,
              orderObj.gstAmount,
              orderObj.total,
              String(orderObj.notes || ""),
            ],
            applyArchiveFormatting_
          );
        }
      } else {
        keptRows.push(rows[i]);
      }
    }

    liveSheet.getRange(2, 1, lastRow - 1, LIVE_ORDER_HEADERS.length).clearContent();
    if (keptRows.length > 0) {
      applyLiveOrderFormatting_(liveSheet, 2, keptRows.length);
      liveSheet.getRange(2, 1, keptRows.length, LIVE_ORDER_HEADERS.length).setValues(keptRows);
    }
  }

  archiveCompletedMonthsIfNeeded_(todayKey, false);

  writeConfigMap_({ lastResetDate: todayKey });
  cfg = readConfigMap_();
  cfg.lastResetDate = todayKey;
  return cfg;
}

function getNextOrderSequence_(cfg) {
  var seq = parseInt(cfg.nextOrderSequence || "1", 10) || 1;
  var overrideIso = cfg.orderSequenceUpdatedAt
    ? normalizeIsoString_(cfg.orderSequenceUpdatedAt)
    : "";
  var overrideCutoffMs = 0;
  if (overrideIso) {
    var ovMs = Date.parse(overrideIso);
    if (!isNaN(ovMs)) {
      overrideCutoffMs = (Math.floor(ovMs / 60000) + 1) * 60000;
    }
  }
  var isAfterOverride = function (tsVal) {
    if (!overrideCutoffMs) return true;
    var iso = normalizeIsoString_(tsVal);
    if (!iso) return false;
    var ms = Date.parse(iso);
    return !isNaN(ms) && ms >= overrideCutoffMs;
  };

  var salesSheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
  if (salesSheet.getLastRow() > 1) {
    var salesVals = salesSheet.getRange(2, 1, salesSheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < salesVals.length; i++) {
      if (!isAfterOverride(salesVals[i][0])) continue;
      var parsed = extractSequenceNumber_(salesVals[i][1]);
      if (parsed >= seq) seq = parsed + 1;
    }
  }
  var liveSheet = getOrCreateSheet_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
  if (liveSheet.getLastRow() > 1) {
    var liveVals = liveSheet.getRange(2, 1, liveSheet.getLastRow() - 1, LIVE_ORDER_HEADERS.length).getValues();
    for (var j = 0; j < liveVals.length; j++) {
      if (!isAfterOverride(liveVals[j][13])) continue;
      var liveSeq = Number(liveVals[j][3] || 0);
      if (liveSeq >= seq) seq = liveSeq + 1;
    }
  }
  var creditSheet = getOrCreateSheet_(SHEETS.CREDITS, CREDIT_HEADERS);
  if (creditSheet.getLastRow() > 1) {
    var creditVals = creditSheet.getRange(2, 1, creditSheet.getLastRow() - 1, CREDIT_HEADERS.length).getValues();
    for (var k = 0; k < creditVals.length; k++) {
      if (!isAfterOverride(creditVals[k][11])) continue;
      var cSeq = Number(creditVals[k][3] || 0);
      if (cSeq >= seq) seq = cSeq + 1;
    }
  }
  return seq;
}

function rowToCreditEntry_(r) {
  var parsedItems = [];
  try {
    parsedItems = JSON.parse(r[6] || "[]");
  } catch (_) {
    parsedItems = [];
  }
  var statusVal = String(r[13] || "unpaid");
  var bDate = normalizeDateKey_(r[1]);
  var createdIso = normalizeIsoString_(r[11]);
  var seq = Number(r[3] || 0) || extractSequenceNumber_(r[2]);
  var ordNum = normalizeOrderNumber_(r[2], seq, bDate || createdIso);
  var rawCreditCol = String(r[0] || "").trim();
  var custCreditId = /^CHMK-UC-\d+$/i.test(rawCreditCol) ? rawCreditCol.toUpperCase() : "";
  return {
    id: ordNum || rawCreditCol,
    creditCustomerId: custCreditId || undefined,
    businessDate: bDate,
    orderNumber: ordNum,
    orderSequence: seq,
    customerName: String(r[4] || ""),
    whatsappNumber: String(r[5] || ""),
    items: parsedItems,
    subtotal: Number(r[7] || 0),
    gstRate: Number(r[8] || 0),
    gstAmount: Number(r[9] || 0),
    total: Number(r[10] || 0),
    createdAt: createdIso,
    updatedAt: normalizeIsoString_(r[12]),
    status: statusVal,
    notes: String(r[14] || "") || undefined,
    deleted: statusVal === "deleted" || statusVal === "cleared",
    sheetSyncStatus: "synced",
  };
}

function creditEntryToRow_(c) {
  var isDel = Boolean(c.deleted) || c.status === "deleted" || c.status === "cleared";
  var statusText = isDel
    ? c.status === "cleared"
      ? "cleared"
      : "deleted"
    : "unpaid";
  var bDate = normalizeDateKey_(c.businessDate) || normalizeDateKey_(c.createdAt);
  var seq = Number(c.orderSequence || 0) || extractSequenceNumber_(c.orderNumber || c.id);
  var ordNum = normalizeOrderNumber_(c.orderNumber || c.id, seq, bDate || c.createdAt);
  var creditCid = String(c.creditCustomerId || "").trim() || (/^CHMK-UC-\d+$/i.test(String(c.id || "")) ? String(c.id).toUpperCase() : "");
  return [
    creditCid || ordNum,
    bDate,
    ordNum,
    seq,
    String(c.customerName || ""),
    String(c.whatsappNumber || ""),
    JSON.stringify(Array.isArray(c.items) ? c.items : []),
    Number(c.subtotal || 0),
    Number(c.gstRate || 0),
    Number(c.gstAmount || 0),
    Number(c.total || 0),
    formatSheetTimestamp_(c.createdAt || new Date()),
    normalizeIsoString_(c.updatedAt) || new Date().toISOString(),
    statusText,
    String(c.notes || ""),
  ];
}

function upsertCreditEntry_(entry) {
  var cfg = readConfigMap_();
  var creditSheet = getOrCreateSheet_(SHEETS.CREDITS, CREDIT_HEADERS);
  var lastRow = creditSheet.getLastRow();
  var matchRowIndex = -1;
  var existingEntry = null;
  var maxSeq = getNextOrderSequence_(cfg) - 1;
  var maxUcSeq = 0;
  var ucIdByCustomerKey = {};

  var saved = JSON.parse(JSON.stringify(entry));
  saved.businessDate = normalizeDateKey_(saved.businessDate) || normalizeDateKey_(saved.createdAt) || normalizeDateKey_(new Date());
  saved.updatedAt = normalizeIsoString_(saved.updatedAt) || new Date().toISOString();
  var incomingCustKey = normalizePhoneMatchKey_(saved.whatsappNumber, saved.customerName);
  var incomingSeq = Number(saved.orderSequence || 0) || extractSequenceNumber_(saved.orderNumber || saved.id);
  var incomingOrderNum = normalizeOrderNumber_(saved.orderNumber || saved.id, incomingSeq, saved.businessDate || saved.createdAt);

  if (lastRow > 1) {
    var rows = creditSheet.getRange(2, 1, lastRow - 1, CREDIT_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var curr = rowToCreditEntry_(rows[i]);
      if (!curr.orderNumber && !curr.id) continue;
      if (curr.creditCustomerId) {
        var ucNum = extractSequenceNumber_(curr.creditCustomerId);
        if (ucNum > maxUcSeq) maxUcSeq = ucNum;
        var ck = normalizePhoneMatchKey_(curr.whatsappNumber, curr.customerName);
        if (ck && !curr.deleted && !ucIdByCustomerKey[ck]) {
          ucIdByCustomerKey[ck] = curr.creditCustomerId;
        }
      }
      if (
        (incomingOrderNum && curr.orderNumber === incomingOrderNum) ||
        (saved.id && curr.id === saved.id && !/^CHMK-UC-/i.test(String(saved.id)))
      ) {
        matchRowIndex = i + 2;
        existingEntry = curr;
      }
      if (curr.orderSequence > maxSeq) maxSeq = curr.orderSequence;
    }
  }

  if (existingEntry && existingEntry.creditCustomerId) {
    saved.creditCustomerId = existingEntry.creditCustomerId;
  } else if (ucIdByCustomerKey[incomingCustKey]) {
    saved.creditCustomerId = ucIdByCustomerKey[incomingCustKey];
  } else if (/^CHMK-UC-\d+$/i.test(String(saved.creditCustomerId || ""))) {
    saved.creditCustomerId = String(saved.creditCustomerId).toUpperCase();
  } else {
    saved.creditCustomerId = formatUnpaidCreditId_(maxUcSeq + 1);
  }

  var isDeleted = Boolean(saved.deleted) || saved.status === "deleted" || saved.status === "cleared";
  if (isDeleted) {
    saved.deleted = true;
    saved.status = saved.status === "cleared" ? "cleared" : "deleted";
    saved.orderNumber = incomingOrderNum;
    saved.id = incomingOrderNum;
    if (matchRowIndex > 0 && existingEntry) {
      if (existingEntry.updatedAt && saved.updatedAt < existingEntry.updatedAt) {
        return {
          credit: existingEntry,
          nextOrderSequence: getNextOrderSequence_(cfg),
          deleted: Boolean(existingEntry.deleted),
        };
      }
      // Remove the row completely from UnpaidCredits instead of leaving deleted/cleared rows
      deleteSheetRowSafely_(creditSheet, matchRowIndex, CREDIT_HEADERS.length);
    }
    if (cfg.deletedCredits !== undefined) {
      removeConfigKeys_(["deletedCredits"]);
    }
    var seqAfterDel = Math.max(getNextOrderSequence_(cfg), (saved.orderSequence || 0) + 1);
    writeConfigMap_({ nextOrderSequence: seqAfterDel });
    return { credit: saved, nextOrderSequence: seqAfterDel, deleted: true };
  }

  saved.status = "unpaid";
  saved.deleted = false;
  if (matchRowIndex > 0 && existingEntry) {
    saved.orderSequence = existingEntry.orderSequence || incomingSeq;
    saved.orderNumber = existingEntry.orderNumber || incomingOrderNum;
    saved.id = saved.orderNumber;
    if (existingEntry.updatedAt && saved.updatedAt < existingEntry.updatedAt) {
      saved = existingEntry;
    } else {
      writeFormattedRow_(creditSheet, matchRowIndex, CREDIT_HEADERS.length, creditEntryToRow_(saved), applyCreditFormatting_);
    }
  } else {
    var conflict = false;
    if (lastRow > 1) {
      var checkRows = creditSheet.getRange(2, 3, lastRow - 1, 1).getValues();
      for (var cIdx = 0; cIdx < checkRows.length; cIdx++) {
        if (String(checkRows[cIdx][0] || "") === incomingOrderNum) {
          conflict = true;
          break;
        }
      }
    }
    if (conflict || !incomingSeq) {
      var allocated = Math.max(maxSeq + 1, getNextOrderSequence_(cfg));
      saved.orderSequence = allocated;
      saved.orderNumber = formatPaddedOrderNumber_(allocated, saved.businessDate || saved.createdAt);
    } else {
      saved.orderSequence = incomingSeq;
      saved.orderNumber = incomingOrderNum;
    }
    saved.id = saved.orderNumber;
    appendFormattedRow_(creditSheet, CREDIT_HEADERS.length, creditEntryToRow_(saved), applyCreditFormatting_);
  }

  var nextSeq = Math.max(getNextOrderSequence_(cfg), (saved.orderSequence || 0) + 1);
  writeConfigMap_({ nextOrderSequence: nextSeq });
  return { credit: saved, nextOrderSequence: nextSeq, deleted: false };
}

function readAllCredits_() {
  var creditSheet = getOrCreateSheet_(SHEETS.CREDITS, CREDIT_HEADERS);
  var lastRow = creditSheet.getLastRow();
  if (lastRow <= 1) return [];
  var rows = creditSheet.getRange(2, 1, lastRow - 1, CREDIT_HEADERS.length).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var c = rowToCreditEntry_(rows[i]);
    if (!c.id || c.deleted || c.status === "deleted" || c.status === "cleared") continue;
    list.push(c);
  }
  return list;
}

function upsertLiveOrder_(order, businessDate) {
  var normalizedOrderDate = normalizeDateKey_(order && order.businessDate);
  var normalizedReqDate = normalizeDateKey_(businessDate);
  var cfg = rolloverIfNeeded_(normalizedReqDate || normalizedOrderDate);
  var effectiveDate = normalizeDateKey_(cfg.lastResetDate) || normalizedReqDate || normalizedOrderDate;
  if (normalizedOrderDate && effectiveDate && normalizedOrderDate < effectiveDate) {
    if (order.status === "completed") {
      appendSalesLedgerIfMissing_(order);
      archiveCompletedMonthsIfNeeded_(effectiveDate, false);
    }
    return { order: order, nextOrderSequence: getNextOrderSequence_(cfg), stale: true };
  }

  var liveSheet = getOrCreateSheet_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
  var lastRow = liveSheet.getLastRow();
  var matchRowIndex = -1;
  var existingOrder = null;
  var maxSeq = getNextOrderSequence_(cfg) - 1;
  var orderNumConflict = false;

  var savedOrder = JSON.parse(JSON.stringify(order));
  savedOrder.businessDate = normalizedOrderDate || effectiveDate;
  savedOrder.updatedAt = normalizeIsoString_(savedOrder.updatedAt) || new Date().toISOString();
  var reqSeq = Number(savedOrder.orderSequence || 0) || extractSequenceNumber_(savedOrder.orderNumber || savedOrder.id);
  var reqOrderNum = normalizeOrderNumber_(savedOrder.orderNumber || savedOrder.id, reqSeq, savedOrder.businessDate || savedOrder.createdAt);

  if (lastRow > 1) {
    var rows = liveSheet.getRange(2, 1, lastRow - 1, LIVE_ORDER_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var curr = rowToLiveOrder_(rows[i]);
      if (!curr.id) continue;
      if (curr.id === reqOrderNum || curr.id === savedOrder.id) {
        matchRowIndex = i + 2;
        existingOrder = curr;
      } else if (curr.orderNumber === reqOrderNum) {
        orderNumConflict = true;
      }
      if (curr.orderSequence > maxSeq) maxSeq = curr.orderSequence;
    }
  }

  var deletedLiveMap = readDeletedMap_(cfg.deletedLiveOrders, 48 * 3600 * 1000);
  if (savedOrder.deleted || savedOrder.status === "deleted") {
    savedOrder.status = "deleted";
    savedOrder.deleted = true;
    savedOrder.orderSequence = reqSeq;
    savedOrder.orderNumber = reqOrderNum;
    savedOrder.id = reqOrderNum;
    if (matchRowIndex > 0 && existingOrder) {
      if (existingOrder.updatedAt && savedOrder.updatedAt < existingOrder.updatedAt) {
        return {
          order: existingOrder,
          nextOrderSequence: getNextOrderSequence_(cfg),
          deleted: existingOrder.status === "deleted",
        };
      }
      // Remove the row completely from LiveOrders instead of keeping deleted tombstones in the sheet
      deleteSheetRowSafely_(liveSheet, matchRowIndex, LIVE_ORDER_HEADERS.length);
    }
    recordDeletedId_("deletedLiveOrders", cfg.deletedLiveOrders, reqOrderNum, savedOrder.updatedAt, 48 * 3600 * 1000);
    var seqAfterDelete = Math.max(getNextOrderSequence_(cfg), (savedOrder.orderSequence || 0) + 1);
    writeConfigMap_({ nextOrderSequence: seqAfterDelete });
    return { order: savedOrder, nextOrderSequence: seqAfterDelete, deleted: true };
  }

  if (
    deletedLiveMap[reqOrderNum] &&
    deletedLiveMap[reqOrderNum] >= savedOrder.updatedAt
  ) {
    savedOrder.status = "deleted";
    savedOrder.deleted = true;
    return { order: savedOrder, nextOrderSequence: getNextOrderSequence_(cfg), deleted: true };
  }

  if (matchRowIndex > 0 && existingOrder) {
    savedOrder.orderSequence = existingOrder.orderSequence || reqSeq;
    savedOrder.orderNumber = existingOrder.orderNumber || reqOrderNum;
    savedOrder.id = savedOrder.orderNumber;
    if (existingOrder.updatedAt && savedOrder.updatedAt < existingOrder.updatedAt) {
      savedOrder = existingOrder;
    } else {
      writeLiveOrderRow_(liveSheet, matchRowIndex, liveOrderToRow_(savedOrder));
    }
  } else {
    if (orderNumConflict || !reqSeq) {
      var allocatedSeq = Math.max(maxSeq + 1, getNextOrderSequence_(cfg));
      savedOrder.orderSequence = allocatedSeq;
      savedOrder.orderNumber = formatPaddedOrderNumber_(allocatedSeq, savedOrder.businessDate || savedOrder.createdAt);
    } else {
      savedOrder.orderSequence = reqSeq;
      savedOrder.orderNumber = reqOrderNum;
    }
    savedOrder.id = savedOrder.orderNumber;
    appendLiveOrderRow_(liveSheet, liveOrderToRow_(savedOrder));
  }

  var nextSeq = Math.max(getNextOrderSequence_(cfg), (savedOrder.orderSequence || 0) + 1);
  writeConfigMap_({ nextOrderSequence: nextSeq });

  if (savedOrder.status === "completed") {
    appendSalesLedgerIfMissing_(savedOrder);
  }

  return { order: savedOrder, nextOrderSequence: nextSeq };
}

function upsertMenuItems_(items, replaceAll) {
  var menuSheet = getOrCreateSheet_(SHEETS.MENU, MENU_HEADERS);
  var lastRow = menuSheet.getLastRow();

  if (replaceAll) {
    var activeRows = [];
    for (var rIdx = 0; rIdx < items.length; rIdx++) {
      var it = items[rIdx];
      if (!it || it.deleted) continue;
      var assignedId = formatMenuItemId_(activeRows.length + 1);
      activeRows.push([
        assignedId,
        String(it.name || ""),
        String(it.description || ""),
        Number(it.price || 0),
        Boolean(it.available),
        Boolean(it.isFrequent),
        formatSheetTimestamp_(it.createdAt || new Date()),
        normalizeIsoString_(it.updatedAt) || new Date().toISOString(),
        false,
        String(it.category || ""),
      ]);
    }
    if (lastRow > 1) {
      deleteSheetTrailingRows_(menuSheet, activeRows.length, MENU_HEADERS.length);
    }
    if (activeRows.length > 0) {
      applyMenuFormatting_(menuSheet, 2, activeRows.length);
      menuSheet.getRange(2, 1, activeRows.length, MENU_HEADERS.length).setValues(activeRows);
    } else if (lastRow > 1) {
      menuSheet.getRange(2, 1, 1, MENU_HEADERS.length).clearContent();
    }
    return;
  }

  var existingById = {};
  var maxMenuSeq = 0;
  if (lastRow > 1) {
    var rows = menuSheet.getRange(2, 1, lastRow - 1, MENU_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var id = String(rows[i][0] || "");
      var mSeq = extractSequenceNumber_(id);
      if (mSeq > maxMenuSeq) maxMenuSeq = mSeq;
      if (id) {
        existingById[id] = {
          rowIndex: i + 2,
          updatedAt: normalizeIsoString_(rows[i][7]),
        };
      }
    }
  }

  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    if (!item) continue;
    var itemId = String(item.id || "");
    if (Boolean(item.deleted)) {
      var delTarget = existingById[itemId];
      if (delTarget) {
        var delRow = delTarget.rowIndex;
        deleteSheetRowSafely_(menuSheet, delRow, MENU_HEADERS.length);
        delete existingById[itemId];
        for (var remId in existingById) {
          if (existingById[remId] && existingById[remId].rowIndex > delRow) {
            existingById[remId].rowIndex -= 1;
          }
        }
      }
      continue;
    }
    if (!/^CHMK-MENU-ID-\d+$/i.test(itemId)) {
      maxMenuSeq += 1;
      itemId = formatMenuItemId_(maxMenuSeq);
    }
    var rowData = [
      itemId,
      String(item.name || ""),
      String(item.description || ""),
      Number(item.price || 0),
      Boolean(item.available),
      Boolean(item.isFrequent),
      formatSheetTimestamp_(item.createdAt || new Date()),
      normalizeIsoString_(item.updatedAt) || new Date().toISOString(),
      false,
      String(item.category || ""),
    ];
    var existing = existingById[itemId];
    if (existing) {
      if (!existing.updatedAt || rowData[7] >= existing.updatedAt) {
        writeFormattedRow_(menuSheet, existing.rowIndex, MENU_HEADERS.length, rowData, applyMenuFormatting_);
      }
    } else {
      appendFormattedRow_(menuSheet, MENU_HEADERS.length, rowData, applyMenuFormatting_);
    }
  }
}

function readAllMenuItems_() {
  var menuSheet = getOrCreateSheet_(SHEETS.MENU, MENU_HEADERS);
  var lastRow = menuSheet.getLastRow();
  if (lastRow <= 1) return [];
  var colCount = Math.min(MENU_HEADERS.length, Math.max(9, menuSheet.getLastColumn()));
  var rows = menuSheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  return rows
    .filter(function (r) {
      var isDel = r[8] === true || String(r[8]).toLowerCase() === "true";
      return !isDel && Boolean(String(r[0] || "").trim() || String(r[1] || "").trim());
    })
    .map(function (r, idx) {
      var rawId = String(r[0] || "").trim();
      var seq = /^CHMK-MENU-ID-\d+$/i.test(rawId) ? extractSequenceNumber_(rawId) : idx + 1;
      return {
        id: /^CHMK-MENU-ID-\d+$/i.test(rawId) ? rawId.toUpperCase() : formatMenuItemId_(seq),
        name: String(r[1] || ""),
        description: String(r[2] || ""),
        price: Number(r[3] || 0),
        available: r[4] === true || String(r[4]).toLowerCase() === "true",
        isFrequent: r[5] === true || String(r[5]).toLowerCase() === "true",
        createdAt: normalizeIsoString_(r[6]),
        updatedAt: normalizeIsoString_(r[7]),
        deleted: false,
        category: colCount >= 10 ? String(r[9] || "").trim() : "",
      };
    });
}

function upsertFavouriteCustomers_(items, replaceAll) {
  var favSheet = getOrCreateSheet_(SHEETS.FAVOURITES, FAVOURITES_HEADERS);
  var lastRow = favSheet.getLastRow();

  if (replaceAll) {
    var activeRows = [];
    for (var fIdx = 0; fIdx < items.length; fIdx++) {
      var fv = items[fIdx];
      if (!fv || fv.deleted) continue;
      activeRows.push([
        formatFavCustomerId_(activeRows.length + 1),
        String(fv.name || ""),
        String(fv.whatsappNumber || ""),
        formatSheetTimestamp_(fv.createdAt || new Date()),
        normalizeIsoString_(fv.updatedAt) || new Date().toISOString(),
        false,
      ]);
    }
    if (lastRow > 1) {
      deleteSheetTrailingRows_(favSheet, activeRows.length, FAVOURITES_HEADERS.length);
    }
    if (activeRows.length > 0) {
      applyFavFormatting_(favSheet, 2, activeRows.length);
      favSheet.getRange(2, 1, activeRows.length, FAVOURITES_HEADERS.length).setValues(activeRows);
    } else if (lastRow > 1) {
      favSheet.getRange(2, 1, 1, FAVOURITES_HEADERS.length).clearContent();
    }
    return;
  }

  var existingById = {};
  var maxFavSeq = 0;
  if (lastRow > 1) {
    var rows = favSheet.getRange(2, 1, lastRow - 1, FAVOURITES_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var id = String(rows[i][0] || "");
      var fSeq = extractSequenceNumber_(id);
      if (fSeq > maxFavSeq) maxFavSeq = fSeq;
      if (id) {
        existingById[id] = {
          rowIndex: i + 2,
          updatedAt: normalizeIsoString_(rows[i][4]),
        };
      }
    }
  }

  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    if (!item) continue;
    var favId = String(item.id || "");
    if (Boolean(item.deleted)) {
      var delFav = existingById[favId];
      if (delFav) {
        var delFavRow = delFav.rowIndex;
        deleteSheetRowSafely_(favSheet, delFavRow, FAVOURITES_HEADERS.length);
        delete existingById[favId];
        for (var remFavId in existingById) {
          if (existingById[remFavId] && existingById[remFavId].rowIndex > delFavRow) {
            existingById[remFavId].rowIndex -= 1;
          }
        }
      }
      continue;
    }
    if (!/^CHMK-FAV-\d+$/i.test(favId)) {
      maxFavSeq += 1;
      favId = formatFavCustomerId_(maxFavSeq);
    }
    var rowData = [
      favId,
      String(item.name || ""),
      String(item.whatsappNumber || ""),
      formatSheetTimestamp_(item.createdAt || new Date()),
      normalizeIsoString_(item.updatedAt) || new Date().toISOString(),
      false,
    ];
    var existing = existingById[favId];
    if (existing) {
      if (!existing.updatedAt || rowData[4] >= existing.updatedAt) {
        writeFormattedRow_(favSheet, existing.rowIndex, FAVOURITES_HEADERS.length, rowData, applyFavFormatting_);
      }
    } else {
      appendFormattedRow_(favSheet, FAVOURITES_HEADERS.length, rowData, applyFavFormatting_);
    }
  }
}

function readAllFavouriteCustomers_() {
  var favSheet = getOrCreateSheet_(SHEETS.FAVOURITES, FAVOURITES_HEADERS);
  var lastRow = favSheet.getLastRow();
  if (lastRow <= 1) return [];
  var rows = favSheet.getRange(2, 1, lastRow - 1, FAVOURITES_HEADERS.length).getValues();
  return rows
    .filter(function (r) {
      var isDel = r[5] === true || String(r[5]).toLowerCase() === "true";
      return !isDel && Boolean(String(r[0] || "").trim() || String(r[1] || "").trim());
    })
    .map(function (r, idx) {
      var rawId = String(r[0] || "").trim();
      var seq = /^CHMK-FAV-\d+$/i.test(rawId) ? extractSequenceNumber_(rawId) : idx + 1;
      return {
        id: /^CHMK-FAV-\d+$/i.test(rawId) ? rawId.toUpperCase() : formatFavCustomerId_(seq),
        name: String(r[1] || ""),
        whatsappNumber: String(r[2] || ""),
        createdAt: normalizeIsoString_(r[3]),
        updatedAt: normalizeIsoString_(r[4]),
        deleted: false,
      };
    });
}

function readAllLiveOrders_() {
  var liveSheet = getOrCreateSheet_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
  var lastRow = liveSheet.getLastRow();
  if (lastRow <= 1) return [];
  var rows = liveSheet.getRange(2, 1, lastRow - 1, LIVE_ORDER_HEADERS.length).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var o = rowToLiveOrder_(rows[i]);
    if (o.id && !o.deleted && o.status !== "deleted") list.push(o);
  }
  return list;
}

function mapSalesRowsToObjects_(values) {
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!r[0] && !r[1]) continue;
    var isLegacy14 = r.length >= 13 && String(r[11] || "").trim().indexOf("[") === 0;
    var rawJsonCell = isLegacy14 ? r[11] : r[10];
    var notesCell = isLegacy14 ? r[13] : r[11];
    var parsedItems = [];
    try {
      parsedItems = JSON.parse(rawJsonCell || "[]");
    } catch (_) {
      parsedItems = [];
    }
    var sub = Number(r[7] || 0);
    var gstAmt = Number(r[8] || 0);
    var tot = Number(r[9] || 0);
    var gstRate = isLegacy14
      ? Number(r[10] || 0)
      : sub > 0 && gstAmt > 0
      ? Math.round((gstAmt / sub) * 10000) / 100
      : 0;
    var isoTs = normalizeIsoString_(r[0]);
    var ordId = normalizeOrderNumber_(r[1], extractSequenceNumber_(r[1]), isoTs || r[0]);
    var totalQtyNum = 0;
    if (typeof r[6] === "number" && !isNaN(r[6])) {
      totalQtyNum = Number(r[6]);
    } else if (/^\d+$/.test(String(r[6] || "").trim())) {
      totalQtyNum = parseInt(String(r[6]).trim(), 10);
    } else {
      for (var qIdx = 0; qIdx < parsedItems.length; qIdx++) {
        totalQtyNum += Number(parsedItems[qIdx].quantity || 0);
      }
      if (totalQtyNum === 0) {
        var qtyMatch = String(r[6] || "").match(/Total\s+(\d+)/i);
        if (qtyMatch) totalQtyNum = parseInt(qtyMatch[1], 10);
      }
    }

    rows.push({
      timestamp: isoTs,
      orderNumber: ordId,
      customerName: String(r[2] || ""),
      whatsappNumber: String(r[3] || ""),
      paymentMethod: String(r[4] || ""),
      itemizedList: String(r[5] || ""),
      quantities: String(totalQtyNum),
      subtotal: sub,
      gst: gstAmt,
      total: tot,
      gstRate: gstRate,
      items: parsedItems,
      notes: String(notesCell || "") || undefined,
    });
  }
  return rows;
}

function readArchiveWorkbookRows_() {
  var cfg = readConfigMap_();
  var archiveBookId = extractSpreadsheetId_(cfg.archiveSpreadsheetInput || "");
  if (!archiveBookId) {
    return { ok: true, rows: [], needsArchiveWorkbook: true };
  }

  var archiveBook = SpreadsheetApp.openById(archiveBookId);
  var allSheets = archiveBook.getSheets();
  var combined = [];

  for (var s = 0; s < allSheets.length; s++) {
    var sh = allSheets[s];
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow <= 1 || lastCol < 10) continue;
    var colCount = Math.min(14, lastCol);
    var values = sh.getRange(2, 1, lastRow - 1, colCount).getValues();
    var parsed = mapSalesRowsToObjects_(values);
    for (var j = 0; j < parsed.length; j++) {
      combined.push(parsed[j]);
    }
  }

  return { ok: true, rows: combined, needsArchiveWorkbook: false };
}

function remapItemsMenuIds_(items, idMap, nameMap) {
  if (!Array.isArray(items)) return [];
  return items.map(function (it) {
    var nextId = idMap[it.menuItemId] || nameMap[String(it.name || "").trim().toLowerCase()] || it.menuItemId;
    return {
      menuItemId: nextId,
      name: it.name,
      unitPrice: it.unitPrice,
      quantity: it.quantity,
    };
  });
}

function migrateSalesSheetToV12_(sheet, menuIdMap, menuNameMap) {
  if (!sheet) return 0;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn ? sheet.getLastColumn() : SALES_HEADERS.length;
  var existingCols = Math.max(SALES_HEADERS.length, lastCol);
  var oldHeaders = lastRow >= 1 ? sheet.getRange(1, 1, 1, existingCols).getValues()[0] : [];
  var hasLegacyHeader =
    oldHeaders.length >= 10 &&
    String(oldHeaders[8] || "").toLowerCase().indexOf("gst rate") !== -1;
  var rawRows =
    lastRow > 1
      ? sheet.getRange(2, 1, lastRow - 1, Math.min(14, existingCols)).getValues()
      : [];

  // Rewrite header row to exact 12 columns and remove trailing legacy columns
  sheet.getRange(1, 1, 1, SALES_HEADERS.length).setValues([SALES_HEADERS]);
  if (lastCol > SALES_HEADERS.length) {
    if (typeof sheet.deleteColumns === "function") {
      sheet.deleteColumns(SALES_HEADERS.length + 1, lastCol - SALES_HEADERS.length);
    } else {
      sheet.getRange(1, SALES_HEADERS.length + 1, Math.max(1, lastRow), lastCol - SALES_HEADERS.length).clearContent();
    }
  }

  if (lastRow <= 1) {
    applySalesSheetFormatting_(sheet, 1, 0);
    return 0;
  }
  var migrated = [];
  for (var i = 0; i < rawRows.length; i++) {
    var r = rawRows[i];
    if (!r[0] && !r[1] && !(r.length >= 13 && r[12])) continue;
    var hasRowContent = Boolean(
      String(r[1] || "").trim() ||
        String(r[2] || "").trim() ||
        String(r[3] || "").trim() ||
        String(r[5] || "").trim() ||
        Number(r[9] || 0) > 0 ||
        Number(r[10] || 0) > 0 ||
        (r.length >= 13 && String(r[12] || "").trim())
    );
    if (!hasRowContent) continue;
    var isLegacy14 =
      hasLegacyHeader ||
      (existingCols >= 13 &&
        (String(r[11] || "").trim().indexOf("[") === 0 ||
          String(r[12] || "") !== "" ||
          String(r[10] || "").trim().indexOf("[") !== 0));
    var subtotalVal = Number(r[7] || 0);
    var gstVal = Number((isLegacy14 ? r[9] : r[8]) || 0);
    var totalVal = Number((isLegacy14 ? r[10] : r[9]) || 0);
    var jsonRaw = isLegacy14 ? r[11] : r[10];
    var notesRaw = isLegacy14 ? r[13] : r[11];
    var parsedItems = [];
    try {
      parsedItems = JSON.parse(jsonRaw || "[]");
    } catch (_e) {
      parsedItems = [];
    }
    parsedItems = remapItemsMenuIds_(parsedItems, menuIdMap, menuNameMap);

    var tsFormatted = formatSheetTimestamp_(r[0]);
    var seq = extractSequenceNumber_(r[1]) || (i + 1);
    var ordId = normalizeOrderNumber_(r[1], seq, r[0]);
    var totalQty = 0;
    if (parsedItems.length > 0) {
      for (var p = 0; p < parsedItems.length; p++) {
        totalQty += Number(parsedItems[p].quantity || 0);
      }
    } else if (typeof r[6] === "number" && !isNaN(r[6])) {
      totalQty = Number(r[6]);
    } else {
      var qm = String(r[6] || "").match(/(\d+)/);
      totalQty = qm ? parseInt(qm[1], 10) : 0;
    }

    var itemizedParts = [];
    if (String(r[5] || "").trim()) {
      itemizedParts.push(String(r[5]).trim());
    } else {
      for (var ip = 0; ip < parsedItems.length; ip++) {
        itemizedParts.push(String(parsedItems[ip].name || "") + " (" + Number(parsedItems[ip].quantity || 0) + ")");
      }
    }

    migrated.push([
      tsFormatted,
      ordId,
      String(r[2] || ""),
      String(r[3] || ""),
      String(r[4] || ""),
      itemizedParts.join(", "),
      Number(totalQty),
      subtotalVal,
      gstVal,
      totalVal,
      JSON.stringify(parsedItems),
      String(notesRaw || ""),
    ]);
  }

  deleteSheetTrailingRows_(sheet, migrated.length, SALES_HEADERS.length);
  if (migrated.length > 0) {
    applySalesSheetFormatting_(sheet, 2, migrated.length);
    sheet.getRange(2, 1, migrated.length, SALES_HEADERS.length).setValues(migrated);
  } else if (lastRow > 1) {
    sheet.getRange(2, 1, 1, SALES_HEADERS.length).clearContent();
  }
  return migrated.length;
}

function migrateExistingWorkbooks_() {
  var cfg = readConfigMap_();
  var updatedRows = 0;

  // 1. Migrate MenuItems -> CHMK-MENU-ID-001..N (packing out deleted rows cleanly)
  var menuSheet = getOrCreateSheet_(SHEETS.MENU, MENU_HEADERS);
  var menuIdMap = {};
  var menuNameMap = {};
  var menuLastRow = menuSheet.getLastRow();
  if (menuLastRow > 1) {
    var colCount = Math.min(MENU_HEADERS.length, Math.max(9, menuSheet.getLastColumn()));
    var mRows = menuSheet.getRange(2, 1, menuLastRow - 1, colCount).getValues();
    var newMenuRows = [];
    for (var mi = 0; mi < mRows.length; mi++) {
      var mr = mRows[mi];
      var oldId = String(mr[0] || "").trim();
      var itemName = String(mr[1] || "").trim();
      var isDel = mr[8] === true || String(mr[8]).toLowerCase() === "true";
      if (!itemName || isDel) continue;
      var newId = formatMenuItemId_(newMenuRows.length + 1);
      if (oldId) menuIdMap[oldId] = newId;
      menuNameMap[itemName.toLowerCase()] = newId;
      newMenuRows.push([
        newId,
        itemName,
        String(mr[2] || ""),
        Number(mr[3] || 0),
        mr[4] === true || String(mr[4]).toLowerCase() === "true",
        mr[5] === true || String(mr[5]).toLowerCase() === "true",
        formatSheetTimestamp_(mr[6] || new Date()),
        normalizeIsoString_(mr[7]) || new Date().toISOString(),
        false,
        colCount >= 10 ? String(mr[9] || "").trim() : "",
      ]);
    }
    deleteSheetTrailingRows_(menuSheet, newMenuRows.length, MENU_HEADERS.length);
    if (newMenuRows.length > 0) {
      applyMenuFormatting_(menuSheet, 2, newMenuRows.length);
      menuSheet.getRange(2, 1, newMenuRows.length, MENU_HEADERS.length).setValues(newMenuRows);
      updatedRows += newMenuRows.length;
    } else {
      menuSheet.getRange(2, 1, 1, MENU_HEADERS.length).clearContent();
    }
  } else {
    applyMenuFormatting_(menuSheet, 1, 0);
  }

  // 2. Migrate FavouriteCustomers -> CHMK-FAV-001..N
  var favSheet = getOrCreateSheet_(SHEETS.FAVOURITES, FAVOURITES_HEADERS);
  var favLastRow = favSheet.getLastRow();
  if (favLastRow > 1) {
    var fRows = favSheet.getRange(2, 1, favLastRow - 1, FAVOURITES_HEADERS.length).getValues();
    var newFavRows = [];
    for (var fi = 0; fi < fRows.length; fi++) {
      var fr = fRows[fi];
      var fName = String(fr[1] || "").trim();
      var fDel = fr[5] === true || String(fr[5]).toLowerCase() === "true";
      if (!fName || fDel) continue;
      newFavRows.push([
        formatFavCustomerId_(newFavRows.length + 1),
        fName,
        String(fr[2] || ""),
        formatSheetTimestamp_(fr[3] || new Date()),
        normalizeIsoString_(fr[4]) || new Date().toISOString(),
        false,
      ]);
    }
    deleteSheetTrailingRows_(favSheet, newFavRows.length, FAVOURITES_HEADERS.length);
    if (newFavRows.length > 0) {
      applyFavFormatting_(favSheet, 2, newFavRows.length);
      favSheet.getRange(2, 1, newFavRows.length, FAVOURITES_HEADERS.length).setValues(newFavRows);
      updatedRows += newFavRows.length;
    } else {
      favSheet.getRange(2, 1, 1, FAVOURITES_HEADERS.length).clearContent();
    }
  } else {
    applyFavFormatting_(favSheet, 1, 0);
  }

  // 3. Migrate LiveOrders -> Order ID === Order Number (CHMK-DDMMYY-000001)
  var liveSheet = getOrCreateSheet_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
  var liveLastRow = liveSheet.getLastRow();
  if (liveLastRow > 1) {
    var lRows = liveSheet.getRange(2, 1, liveLastRow - 1, LIVE_ORDER_HEADERS.length).getValues();
    var newLiveRows = [];
    for (var li = 0; li < lRows.length; li++) {
      var parsedLive = rowToLiveOrder_(lRows[li]);
      if ((!parsedLive.orderNumber && !parsedLive.id) || parsedLive.deleted || parsedLive.status === "deleted") continue;
      parsedLive.items = remapItemsMenuIds_(parsedLive.items, menuIdMap, menuNameMap);
      newLiveRows.push(liveOrderToRow_(parsedLive));
    }
    deleteSheetTrailingRows_(liveSheet, newLiveRows.length, LIVE_ORDER_HEADERS.length);
    if (newLiveRows.length > 0) {
      applyLiveOrderFormatting_(liveSheet, 2, newLiveRows.length);
      liveSheet.getRange(2, 1, newLiveRows.length, LIVE_ORDER_HEADERS.length).setValues(newLiveRows);
      updatedRows += newLiveRows.length;
    } else {
      liveSheet.getRange(2, 1, 1, LIVE_ORDER_HEADERS.length).clearContent();
    }
  } else {
    applyLiveOrderFormatting_(liveSheet, 1, 0);
  }

  // 4. Migrate MidnightArchive
  var archSheet = getOrCreateSheet_(SHEETS.MIDNIGHT_ARCHIVE, ARCHIVE_HEADERS);
  var archLastRow = archSheet.getLastRow();
  if (archLastRow > 1) {
    var aRows = archSheet.getRange(2, 1, archLastRow - 1, ARCHIVE_HEADERS.length).getValues();
    var newArchRows = [];
    for (var ai = 0; ai < aRows.length; ai++) {
      var ar = aRows[ai];
      if (!ar[0] && !ar[2] && !ar[3]) continue;
      var aDate = normalizeDateKey_(ar[1]) || normalizeDateKey_(ar[0]);
      var aOrdId = normalizeOrderNumber_(ar[3] || ar[2], ai + 1, aDate || ar[0]);
      var aItems = [];
      try { aItems = JSON.parse(ar[7] || "[]"); } catch (_ae) { aItems = []; }
      aItems = remapItemsMenuIds_(aItems, menuIdMap, menuNameMap);
      newArchRows.push([
        formatSheetTimestamp_(ar[0]),
        aDate,
        aOrdId,
        aOrdId,
        String(ar[4] || ""),
        String(ar[5] || ""),
        String(ar[6] || ""),
        JSON.stringify(aItems),
        Number(ar[8] || 0),
        Number(ar[9] || 0),
        Number(ar[10] || 0),
        String(ar[11] || ""),
      ]);
    }
    archSheet.getRange(2, 1, archLastRow - 1, ARCHIVE_HEADERS.length).clearContent();
    if (newArchRows.length > 0) {
      applyArchiveFormatting_(archSheet, 2, newArchRows.length);
      archSheet.getRange(2, 1, newArchRows.length, ARCHIVE_HEADERS.length).setValues(newArchRows);
      updatedRows += newArchRows.length;
    }
  } else {
    applyArchiveFormatting_(archSheet, 1, 0);
  }

  // 5. Migrate UnpaidCredits -> CHMK-UC-001 per unique individual + CHMK-DDMMYY-0000xx Order ID
  var creditSheet = getOrCreateSheet_(SHEETS.CREDITS, CREDIT_HEADERS);
  creditSheet.getRange(1, 1, 1, CREDIT_HEADERS.length).setValues([CREDIT_HEADERS]);
  var creditLastRow = creditSheet.getLastRow();
  if (creditLastRow > 1) {
    var cRows = creditSheet.getRange(2, 1, creditLastRow - 1, CREDIT_HEADERS.length).getValues();
    var ucKeyMap = {};
    var nextUc = 1;
    var newCreditRows = [];
    for (var ci = 0; ci < cRows.length; ci++) {
      var parsedCred = rowToCreditEntry_(cRows[ci]);
      if (
        (!parsedCred.orderNumber && !parsedCred.id) ||
        parsedCred.deleted ||
        parsedCred.status === "deleted" ||
        parsedCred.status === "cleared"
      ) {
        continue;
      }
      parsedCred.items = remapItemsMenuIds_(parsedCred.items, menuIdMap, menuNameMap);
      var custKey = normalizePhoneMatchKey_(parsedCred.whatsappNumber, parsedCred.customerName);
      if (!ucKeyMap[custKey]) {
        ucKeyMap[custKey] = formatUnpaidCreditId_(nextUc);
        nextUc += 1;
      }
      parsedCred.creditCustomerId = ucKeyMap[custKey];
      newCreditRows.push(creditEntryToRow_(parsedCred));
    }
    deleteSheetTrailingRows_(creditSheet, newCreditRows.length, CREDIT_HEADERS.length);
    if (newCreditRows.length > 0) {
      applyCreditFormatting_(creditSheet, 2, newCreditRows.length);
      creditSheet.getRange(2, 1, newCreditRows.length, CREDIT_HEADERS.length).setValues(newCreditRows);
      updatedRows += newCreditRows.length;
    } else {
      creditSheet.getRange(2, 1, 1, CREDIT_HEADERS.length).clearContent();
    }
  } else {
    applyCreditFormatting_(creditSheet, 1, 0);
  }

  // 6. Migrate SalesLedger in Workbook 1
  var salesSheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
  updatedRows += migrateSalesSheetToV12_(salesSheet, menuIdMap, menuNameMap);

  // 7. Migrate every monthly archive sheet in Workbook 2
  var archiveBookId = extractSpreadsheetId_(cfg.archiveSpreadsheetInput || "");
  var archiveTabsMigrated = 0;
  if (archiveBookId) {
    try {
      var archiveBook = SpreadsheetApp.openById(archiveBookId);
      var allArchSheets = archiveBook.getSheets();
      for (var sIdx = 0; sIdx < allArchSheets.length; sIdx++) {
        var archTab = allArchSheets[sIdx];
        if (archTab.getLastRow() >= 1 && archTab.getLastColumn() >= 10) {
          updatedRows += migrateSalesSheetToV12_(archTab, menuIdMap, menuNameMap);
          archiveTabsMigrated += 1;
        }
      }
    } catch (_archErr) {
      // ignore unreachable archive workbook during migration
    }
  }

  var nextSeq = getNextOrderSequence_(cfg);
  removeConfigKeys_(["deletedCredits"]);
  var migUpdates = { migratedV12: "true", migratedV14: "true", nextOrderSequence: nextSeq };
  if (cfg.upiVpa === undefined) migUpdates.upiVpa = "";
  writeConfigMap_(migUpdates);
  return {
    ok: true,
    migratedRows: updatedRows,
    archiveTabsMigrated: archiveTabsMigrated,
    nextOrderSequence: nextSeq,
  };
}

function ensureMigratedV12_() {
  var cfg = readConfigMap_();
  if (cfg.migratedV12 !== "true" || cfg.migratedV14 !== "true") {
    migrateExistingWorkbooks_();
  } else if (cfg.upiVpa === undefined) {
    writeConfigMap_({ upiVpa: "" });
  }
}

function buildSyncPayload_(businessDate) {
  ensureMigratedV12_();
  var cfg = rolloverIfNeeded_(businessDate);
  var nextSeq = getNextOrderSequence_(cfg);
  var parsedCategories;
  if (cfg.menuCategories !== undefined && cfg.menuCategories !== "") {
    try {
      var catArr = JSON.parse(cfg.menuCategories);
      if (Array.isArray(catArr)) {
        parsedCategories = catArr;
      }
    } catch (_err) {
      parsedCategories = undefined;
    }
  }
  return {
    ok: true,
    syncVersion: 15,
    businessDate: String(businessDate || cfg.lastResetDate || ""),
    lastResetDate: String(cfg.lastResetDate || ""),
    nextOrderSequence: nextSeq,
    liveOrders: readAllLiveOrders_(),
    unpaidCredits: readAllCredits_(),
    menuItems: readAllMenuItems_(),
    favouriteCustomers: readAllFavouriteCustomers_(),
    deletedOrderIds: readDeletedMap_(cfg.deletedLiveOrders, 48 * 3600 * 1000),
    config: {
      cafeName: cfg.cafeName || undefined,
      logoText: cfg.logoText || undefined,
      logoImageUrl: cfg.logoImageUrl !== undefined ? cfg.logoImageUrl : undefined,
      showHeaderLogoText:
        cfg.showHeaderLogoText !== undefined && cfg.showHeaderLogoText !== ""
          ? String(cfg.showHeaderLogoText).toLowerCase() === "true"
          : undefined,
      currencySymbol: cfg.currencySymbol || undefined,
      gstRate: cfg.gstRate !== undefined && cfg.gstRate !== "" ? Number(cfg.gstRate) : undefined,
      defaultCountryCode: cfg.defaultCountryCode || undefined,
      archiveSpreadsheetInput:
        cfg.archiveSpreadsheetInput !== undefined ? cfg.archiveSpreadsheetInput : undefined,
      businessOpen:
        cfg.businessOpen !== undefined && cfg.businessOpen !== ""
          ? String(cfg.businessOpen).toLowerCase() === "true"
          : undefined,
      instagramUrl: cfg.instagramUrl !== undefined ? cfg.instagramUrl : undefined,
      googleBusinessUrl: cfg.googleBusinessUrl !== undefined ? cfg.googleBusinessUrl : undefined,
      upiVpa: cfg.upiVpa !== undefined ? cfg.upiVpa : undefined,
      whatsappPreviewUrl: cfg.whatsappPreviewUrl !== undefined ? cfg.whatsappPreviewUrl : undefined,
      siteBaseUrl: cfg.siteBaseUrl !== undefined ? cfg.siteBaseUrl : undefined,
      spooApiKey: cfg.spooApiKey !== undefined ? cfg.spooApiKey : undefined,
      spooApiKeyBackup1: cfg.spooApiKeyBackup1 !== undefined ? cfg.spooApiKeyBackup1 : undefined,
      spooApiKeyBackup2: cfg.spooApiKeyBackup2 !== undefined ? cfg.spooApiKeyBackup2 : undefined,
      authUsername: cfg.authUsername !== undefined ? cfg.authUsername : undefined,
      authPassword: cfg.authPassword !== undefined ? cfg.authPassword : undefined,
      lastClearedOrdersAt: cfg.lastClearedOrdersAt || undefined,
      lastResetWorkbookAt: cfg.lastResetWorkbookAt || undefined,
      orderSequenceUpdatedAt: cfg.orderSequenceUpdatedAt || undefined,
      menuCategories: parsedCategories,
      nextOrderSequence: nextSeq,
      configUpdatedAt: cfg.configUpdatedAt || undefined,
    },
  };
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    ensureMigratedV12_();
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var action = body.action || "legacy_sale";

    if (action === "upsert_order") {
      var res = upsertLiveOrder_(body.order || {}, body.businessDate);
      return jsonResponse_({
        ok: true,
        syncVersion: 15,
        order: res.order,
        nextOrderSequence: res.nextOrderSequence,
        stale: Boolean(res.stale),
        deleted: Boolean(res.deleted),
      });
    }

    if (action === "upsert_credit") {
      var creditRes = upsertCreditEntry_(body.credit || {});
      return jsonResponse_({
        ok: true,
        syncVersion: 15,
        credit: creditRes.credit,
        nextOrderSequence: creditRes.nextOrderSequence,
        deleted: Boolean(creditRes.deleted),
      });
    }

    if (action === "upsert_menu") {
      upsertMenuItems_(
        Array.isArray(body.items) ? body.items : body.item ? [body.item] : [],
        Boolean(body.replaceAll)
      );
      return jsonResponse_({ ok: true, menuItems: readAllMenuItems_() });
    }

    if (action === "upsert_favourites") {
      upsertFavouriteCustomers_(
        Array.isArray(body.items) ? body.items : body.item ? [body.item] : [],
        Boolean(body.replaceAll)
      );
      return jsonResponse_({ ok: true, favouriteCustomers: readAllFavouriteCustomers_() });
    }

    if (action === "set_order_sequence") {
      var reqNextSeq = Math.max(1, Math.floor(Number(body.nextOrderSequence) || 1));
      var serverNowIso = new Date().toISOString();
      var reqSeqIso = body.orderSequenceUpdatedAt ? normalizeIsoString_(body.orderSequenceUpdatedAt) : "";
      var seqTs = reqSeqIso && reqSeqIso > serverNowIso ? reqSeqIso : serverNowIso;
      writeConfigMap_({
        nextOrderSequence: String(reqNextSeq),
        orderSequenceUpdatedAt: seqTs,
        configUpdatedAt: seqTs,
      });
      return jsonResponse_({
        ok: true,
        syncVersion: 15,
        nextOrderSequence: reqNextSeq,
        orderSequenceUpdatedAt: seqTs,
      });
    }

    if (action === "save_settings") {
      var cfg = readConfigMap_();
      var incomingCfg = body.settings || {};
      var updates = {};
      if (!cfg.configUpdatedAt || !incomingCfg.configUpdatedAt || incomingCfg.configUpdatedAt >= cfg.configUpdatedAt) {
        if (incomingCfg.cafeName !== undefined) updates.cafeName = incomingCfg.cafeName;
        if (incomingCfg.logoText !== undefined) updates.logoText = incomingCfg.logoText;
        if (incomingCfg.logoImageUrl !== undefined) updates.logoImageUrl = incomingCfg.logoImageUrl;
        if (incomingCfg.showHeaderLogoText !== undefined) {
          updates.showHeaderLogoText = Boolean(incomingCfg.showHeaderLogoText);
        }
        if (incomingCfg.currencySymbol !== undefined) updates.currencySymbol = incomingCfg.currencySymbol;
        if (incomingCfg.gstRate !== undefined) updates.gstRate = incomingCfg.gstRate;
        if (incomingCfg.defaultCountryCode !== undefined) updates.defaultCountryCode = incomingCfg.defaultCountryCode;
        if (incomingCfg.archiveSpreadsheetInput !== undefined) {
          updates.archiveSpreadsheetInput = incomingCfg.archiveSpreadsheetInput;
        }
        if (incomingCfg.businessOpen !== undefined) {
          updates.businessOpen = Boolean(incomingCfg.businessOpen);
        }
        if (incomingCfg.instagramUrl !== undefined) {
          updates.instagramUrl = incomingCfg.instagramUrl;
        }
        if (incomingCfg.googleBusinessUrl !== undefined) {
          updates.googleBusinessUrl = incomingCfg.googleBusinessUrl;
        }
        if (incomingCfg.upiVpa !== undefined) {
          updates.upiVpa = String(incomingCfg.upiVpa || "").trim();
        }
        if (incomingCfg.whatsappPreviewUrl !== undefined) {
          updates.whatsappPreviewUrl = incomingCfg.whatsappPreviewUrl;
        }
        if (incomingCfg.siteBaseUrl !== undefined) {
          updates.siteBaseUrl = incomingCfg.siteBaseUrl;
        }
        if (incomingCfg.spooApiKey !== undefined) {
          updates.spooApiKey = incomingCfg.spooApiKey;
        }
        if (incomingCfg.spooApiKeyBackup1 !== undefined) {
          updates.spooApiKeyBackup1 = incomingCfg.spooApiKeyBackup1;
        }
        if (incomingCfg.spooApiKeyBackup2 !== undefined) {
          updates.spooApiKeyBackup2 = incomingCfg.spooApiKeyBackup2;
        }
        if (incomingCfg.authUsername !== undefined) {
          updates.authUsername = String(incomingCfg.authUsername);
        }
        if (incomingCfg.authPassword !== undefined) {
          updates.authPassword = String(incomingCfg.authPassword);
        }
        if (Array.isArray(incomingCfg.menuCategories)) {
          updates.menuCategories = JSON.stringify(incomingCfg.menuCategories);
        }
        updates.configUpdatedAt = incomingCfg.configUpdatedAt || new Date().toISOString();
      }
      if (incomingCfg.nextOrderSequence !== undefined) {
        var manualSeq = Math.max(1, Math.floor(Number(incomingCfg.nextOrderSequence) || 1));
        var inSeqTs = String(incomingCfg.orderSequenceUpdatedAt || incomingCfg.configUpdatedAt || new Date().toISOString());
        if (
          Boolean(incomingCfg.forceOrderSequence) ||
          !cfg.orderSequenceUpdatedAt ||
          inSeqTs >= cfg.orderSequenceUpdatedAt
        ) {
          updates.nextOrderSequence = String(manualSeq);
          updates.orderSequenceUpdatedAt = inSeqTs;
          if (!updates.configUpdatedAt) updates.configUpdatedAt = inSeqTs;
        }
      }
      if (Object.keys(updates).length > 0) {
        writeConfigMap_(updates);
      }
      return jsonResponse_({ ok: true });
    }

    if (action === "midnight_reset") {
      return jsonResponse_(buildSyncPayload_(body.businessDate));
    }

    if (action === "archive_months") {
      var archiveRes = archiveCompletedMonthsIfNeeded_(body.businessDate, true);
      return jsonResponse_({
        ok: true,
        archivedCount: archiveRes.archivedCount || 0,
        skippedNoWorkbook2: Boolean(archiveRes.skippedNoWorkbook2),
      });
    }

    if (action === "migrate_workbooks") {
      return jsonResponse_(migrateExistingWorkbooks_());
    }

    if (action === "clear_orders") {
      var clearedAt = String(body.clearedAt || new Date().toISOString());
      clearSheetDataRows_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
      clearSheetDataRows_(SHEETS.SALES, SALES_HEADERS);
      clearSheetDataRows_(SHEETS.MIDNIGHT_ARCHIVE, ARCHIVE_HEADERS);
      writeConfigMap_({
        deletedLiveOrders: "{}",
        lastClearedOrdersAt: clearedAt,
        configUpdatedAt: clearedAt,
      });
      return jsonResponse_(buildSyncPayload_(body.businessDate));
    }

    if (action === "reset_workbook") {
      var resetAt = String(body.resetAt || new Date().toISOString());
      var resetDate = normalizeDateKey_(body.businessDate || "") || getSheetDateKey_(new Date());
      clearSheetDataRows_(SHEETS.SALES, SALES_HEADERS);
      clearSheetDataRows_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
      clearSheetDataRows_(SHEETS.MIDNIGHT_ARCHIVE, ARCHIVE_HEADERS);
      clearSheetDataRows_(SHEETS.CREDITS, CREDIT_HEADERS);
      clearSheetDataRows_(SHEETS.MENU, MENU_HEADERS);
      clearSheetDataRows_(SHEETS.FAVOURITES, FAVOURITES_HEADERS);
      removeConfigKeys_(["deletedCredits"]);
      writeConfigMap_({
        nextOrderSequence: "1",
        lastResetDate: resetDate,
        lastArchivedMonth: "",
        deletedLiveOrders: "{}",
        lastClearedOrdersAt: resetAt,
        lastResetWorkbookAt: resetAt,
        configUpdatedAt: resetAt,
      });
      return jsonResponse_(buildSyncPayload_(resetDate));
    }

    if (action === "push_all") {
      var bDate = body.businessDate;
      rolloverIfNeeded_(bDate);
      if (Array.isArray(body.menuItems) && body.menuItems.length > 0) {
        upsertMenuItems_(body.menuItems, false);
      }
      if (Array.isArray(body.favouriteCustomers) && body.favouriteCustomers.length > 0) {
        upsertFavouriteCustomers_(body.favouriteCustomers, false);
      }
      if (Array.isArray(body.orders)) {
        for (var i = 0; i < body.orders.length; i++) {
          upsertLiveOrder_(body.orders[i], bDate);
        }
      }
      if (Array.isArray(body.credits)) {
        for (var c = 0; c < body.credits.length; c++) {
          upsertCreditEntry_(body.credits[c]);
        }
      }
      return jsonResponse_(buildSyncPayload_(bDate));
    }

    if (action === "legacy_sale") {
      appendSalesLedgerIfMissing_(body);
      return jsonResponse_({ ok: true, orderNumber: String(body.orderNumber || "") });
    }

    return jsonResponse_({
      ok: false,
      error:
        "Unsupported action '" +
        String(action) +
        "'. Please update & redeploy the latest Code.gs script from Settings.",
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var action = (e && e.parameter && e.parameter.action) || "list";
    if (action === "ping") {
      lock.waitLock(10000);
      locked = true;
      ensureMigratedV12_();
      var cfg = readConfigMap_();
      var archiveId = extractSpreadsheetId_(
        (e && e.parameter && e.parameter.archiveInput) || cfg.archiveSpreadsheetInput || ""
      );
      var archiveName = "";
      if (archiveId) {
        var archBook = SpreadsheetApp.openById(archiveId);
        archiveName = archBook.getName();
      }
      return jsonResponse_({
        ok: true,
        sheetName: SHEETS.SALES,
        archiveBookName: archiveName,
        syncVersion: 15,
      });
    }

    if (action === "migrate_workbooks") {
      lock.waitLock(15000);
      locked = true;
      return jsonResponse_(migrateExistingWorkbooks_());
    }

    if (action === "sync") {
      lock.waitLock(10000);
      locked = true;
      var businessDate = (e && e.parameter && e.parameter.businessDate) || "";
      return jsonResponse_(buildSyncPayload_(businessDate));
    }

    if (action === "get_order") {
      var targetRaw = String((e && e.parameter && e.parameter.id) || "").trim().replace(/^#/, "");
      var targetLower = targetRaw.toLowerCase();
      var targetSeq = extractSequenceNumber_(targetRaw);
      var cfgMap = readConfigMap_();
      var cfgPayload = {
        cafeName: cfgMap.cafeName || undefined,
        logoText: cfgMap.logoText || undefined,
        logoImageUrl: cfgMap.logoImageUrl !== undefined ? cfgMap.logoImageUrl : undefined,
        currencySymbol: cfgMap.currencySymbol || undefined,
        gstRate: cfgMap.gstRate !== undefined && cfgMap.gstRate !== "" ? Number(cfgMap.gstRate) : undefined,
        defaultCountryCode: cfgMap.defaultCountryCode || undefined,
        instagramUrl: cfgMap.instagramUrl !== undefined ? cfgMap.instagramUrl : undefined,
        googleBusinessUrl: cfgMap.googleBusinessUrl !== undefined ? cfgMap.googleBusinessUrl : undefined,
        upiVpa: cfgMap.upiVpa !== undefined ? cfgMap.upiVpa : undefined,
      };
      var isMatch = function (candId, candNum) {
        if (candId && String(candId).trim().toLowerCase() === targetLower) return true;
        if (candNum) {
          var cn = String(candNum).trim().replace(/^#/, "").toLowerCase();
          if (cn === targetLower) return true;
          var cnSeq = extractSequenceNumber_(cn);
          if (targetSeq > 0 && cnSeq === targetSeq) return true;
        }
        return false;
      };

      var liveOrders = readAllLiveOrders_();
      for (var li = 0; li < liveOrders.length; li++) {
        if (!liveOrders[li].deleted && isMatch(liveOrders[li].id, liveOrders[li].orderNumber)) {
          return jsonResponse_({ ok: true, found: true, order: liveOrders[li], config: cfgPayload });
        }
      }

      var credits = readAllCredits_();
      for (var ci = 0; ci < credits.length; ci++) {
        if (!credits[ci].deleted && isMatch(credits[ci].id, credits[ci].orderNumber)) {
          var cItem = credits[ci];
          return jsonResponse_({
            ok: true,
            found: true,
            config: cfgPayload,
            order: {
              id: cItem.id,
              businessDate: cItem.businessDate,
              orderNumber: cItem.orderNumber,
              orderSequence: cItem.orderSequence,
              customerName: cItem.customerName,
              whatsappNumber: cItem.whatsappNumber,
              paymentMethod: "UPI",
              items: cItem.items,
              subtotal: cItem.subtotal,
              gstRate: cItem.gstRate,
              gstAmount: cItem.gstAmount,
              total: cItem.total,
              notes: cItem.notes ? "Unpaid Credit • " + cItem.notes : "Unpaid Credit (Pay Later)",
              status: "pending",
              createdAt: cItem.createdAt,
              updatedAt: cItem.updatedAt,
              sheetSyncStatus: "synced",
            },
          });
        }
      }

      var salesSheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
      if (salesSheet.getLastRow() > 1) {
        var sColCount = Math.min(14, Math.max(SALES_HEADERS.length, salesSheet.getLastColumn()));
        var sVals = salesSheet.getRange(2, 1, salesSheet.getLastRow() - 1, sColCount).getValues();
        for (var si = 0; si < sVals.length; si++) {
          var mappedSale = mapSalesRowsToObjects_([sVals[si]])[0];
          if (mappedSale && isMatch(mappedSale.orderNumber, mappedSale.orderNumber)) {
            return jsonResponse_({
              ok: true,
              found: true,
              config: cfgPayload,
              order: {
                id: mappedSale.orderNumber,
                businessDate: normalizeDateKey_(mappedSale.timestamp),
                orderNumber: mappedSale.orderNumber,
                orderSequence: extractSequenceNumber_(mappedSale.orderNumber),
                customerName: mappedSale.customerName || "Customer",
                whatsappNumber: mappedSale.whatsappNumber || "",
                paymentMethod: mappedSale.paymentMethod || "UPI",
                items: mappedSale.items || [],
                subtotal: mappedSale.subtotal || 0,
                gstRate: mappedSale.gstRate || 0,
                gstAmount: mappedSale.gst || 0,
                total: mappedSale.total || 0,
                notes: mappedSale.notes,
                status: "completed",
                createdAt: mappedSale.timestamp,
                completedAt: mappedSale.timestamp,
                updatedAt: mappedSale.timestamp,
                sheetSyncStatus: "synced",
              },
            });
          }
        }
      }

      var archRes = readArchiveWorkbookRows_();
      if (archRes && Array.isArray(archRes.rows)) {
        for (var ai = 0; ai < archRes.rows.length; ai++) {
          var ar = archRes.rows[ai];
          if (isMatch(ar.orderNumber, ar.orderNumber)) {
            return jsonResponse_({
              ok: true,
              found: true,
              config: cfgPayload,
              order: {
                id: ar.orderNumber,
                businessDate: normalizeDateKey_(ar.timestamp),
                orderNumber: ar.orderNumber,
                orderSequence: extractSequenceNumber_(ar.orderNumber),
                customerName: ar.customerName || "Customer",
                whatsappNumber: ar.whatsappNumber || "",
                paymentMethod: ar.paymentMethod || "UPI",
                items: ar.items || [],
                subtotal: ar.subtotal || 0,
                gstRate: ar.gstRate || 0,
                gstAmount: ar.gst || 0,
                total: ar.total || 0,
                notes: ar.notes,
                status: "completed",
                createdAt: ar.timestamp,
                completedAt: ar.timestamp,
                updatedAt: ar.timestamp,
                sheetSyncStatus: "synced",
              },
            });
          }
        }
      }

      return jsonResponse_({ ok: true, found: false, config: cfgPayload });
    }

    if (action === "list_archive") {
      return jsonResponse_(readArchiveWorkbookRows_());
    }

    var sheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse_({ ok: true, rows: [] });
    }

    var colC = Math.min(14, Math.max(SALES_HEADERS.length, sheet.getLastColumn()));
    var values = sheet.getRange(2, 1, lastRow - 1, colC).getValues();
    return jsonResponse_({ ok: true, rows: mapSalesRowsToObjects_(values) });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}
