/**
 * Chumuk Cafe — 2-Workbook Sync, Month-End Archiver & Sales Ledger (Google Apps Script)
 * Script Version: Sync v10 (Menu Categories, spoo.me Config, Multi-Device Sync, Unpaid Credits & E-Bill Lookup)
 *
 * Workbook 1 (THIS Spreadsheet — Live Operations & Current Month Daily Sales):
 * - SalesLedger: Current month's completed sales (powers Daily/Weekly Analytics & Order History).
 *                Archived to Workbook 2 and wiped clean automatically when the month ends.
 * - LiveOrders: Today's active Pending + Completed orders synced across all devices (reset at 12:00 AM).
 * - UnpaidCredits: Multi-day pay-later customer credit entries (persists across midnight resets until cleared).
 * - MidnightArchive: Safety archive of any unpaid Pending orders cleared at 12:00 AM.
 * - MenuItems: Shared cafe menu (including Categories) synced across all devices.
 * - AppConfig: Shared cafe settings, menu categories, continuous Order ID sequence, Workbook 2 ID, social/preview/shortener config, and reset dates.
 *
 * Workbook 2 (Archive Spreadsheet — Monthly & Yearly History):
 * - Automatically receives finished-month tabs named e.g. "Dec 2026", "Jan 2027".
 * - Powers Monthly and Yearly views in Analytics.
 *
 * Setup & Updating (Sync v10):
 * 1. Create Workbook 1 & Workbook 2 in the same Google account.
 * 2. In Workbook 1 -> Extensions -> Apps Script -> paste this entire script into Code.gs -> Save.
 * 3. First time: Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 *    When updating to Sync v10: Deploy -> Manage deployments -> Edit (pencil) -> Version: New version -> Deploy.
 *    Approve Google's permission prompt so Workbook 1 can write to Workbook 2.
 * 4. In Chumuk Cafe Settings, paste Workbook 1's /exec URL AND Workbook 2's Sheet URL/ID,
 *    then click Test Connection to verify "Sync v10".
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
  "Order Number",
  "Customer Name",
  "WhatsApp Number",
  "Payment Method",
  "Itemized List",
  "Quantities",
  "Subtotal",
  "GST",
  "Grand Total",
  "GST Rate (%)",
  "Items JSON",
  "Order ID",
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
  "Order Number",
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

function getOrCreateSheetInBook_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headers.length) {
    for (var c = sheet.getLastColumn() + 1; c <= headers.length; c++) {
      sheet.getRange(1, c).setValue(headers[c - 1]).setFontWeight("bold");
    }
  }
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

function formatPaddedOrderNumber_(seq) {
  var n = Math.max(1, parseInt(seq, 10) || 1);
  var s = String(n);
  while (s.length < 6) s = "0" + s;
  return s;
}

function formatDateKeyInSheetTz_(dateObj) {
  if (typeof Utilities !== "undefined" && Utilities.formatDate) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = (ss && ss.getSpreadsheetTimeZone && ss.getSpreadsheetTimeZone()) || "Asia/Kolkata";
    return Utilities.formatDate(dateObj, tz, "yyyy-MM-dd");
  }
  var m = dateObj.getMonth() + 1;
  var d = dateObj.getDate();
  return (
    dateObj.getFullYear() +
    "-" +
    (m < 10 ? "0" + m : String(m)) +
    "-" +
    (d < 10 ? "0" + d : String(d))
  );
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
  var parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return s;
}

function normalizeOrderNumber_(val, seqFallback) {
  var raw = String(val === undefined || val === null ? "" : val).trim();
  if (/^\d{6,}$/.test(raw)) return raw;
  var n = parseInt(raw, 10);
  if (!n && seqFallback) n = parseInt(String(seqFallback), 10);
  if (n > 0) return formatPaddedOrderNumber_(n);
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

function appendSalesLedgerIfMissing_(order) {
  var sheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
  var orderNumber = String(order.orderNumber || "");
  var orderId = String(order.id || "");
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var existing = sheet.getRange(2, 1, lastRow - 1, SALES_HEADERS.length).getValues();
    for (var i = 0; i < existing.length; i++) {
      var rowOrderNum = String(existing[i][1] || "");
      var rowOrderId = String(existing[i][12] || "");
      if ((orderId && rowOrderId === orderId) || (!rowOrderId && orderNumber && rowOrderNum === orderNumber)) {
        return false;
      }
    }
  }

  var items = Array.isArray(order.items) ? order.items : [];
  var itemizedParts = [];
  var qtyParts = [];
  var totalQty = 0;
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    var qty = Number(it.quantity || 0);
    totalQty += qty;
    itemizedParts.push(String(it.name || "") + " (" + qty + ")");
    qtyParts.push(String(it.name || "") + ": " + qty);
  }

  sheet.appendRow([
    order.completedAt || order.timestamp || order.createdAt || new Date().toISOString(),
    orderNumber,
    String(order.customerName || ""),
    String(order.whatsappNumber || ""),
    String(order.paymentMethod || ""),
    order.itemizedList || itemizedParts.join(", "),
    order.quantities || ("Total " + totalQty + " (" + qtyParts.join(" | ") + ")"),
    Number(order.subtotal || 0),
    Number(order.gstAmount !== undefined ? order.gstAmount : order.gst || 0),
    Number(order.total || 0),
    Number(order.gstRate || 0),
    JSON.stringify(items),
    orderId,
    String(order.notes || ""),
  ]);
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
    if (!row[0] && !row[1] && !row[12]) continue;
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

  // Write to Workbook 2 FIRST (fail safely before wiping Workbook 1)
  var archiveBook = SpreadsheetApp.openById(archiveBookId);
  for (var monthKey in rowsToArchiveByMonth) {
    if (!Object.prototype.hasOwnProperty.call(rowsToArchiveByMonth, monthKey)) continue;
    var tabName = formatArchiveTabName_(monthKey);
    var targetSheet = getOrCreateSheetInBook_(archiveBook, tabName, SALES_HEADERS);
    var targetLastRow = targetSheet.getLastRow();
    var seenOrderIds = {};
    var seenOrderNums = {};

    if (targetLastRow > 1) {
      var existingVals = targetSheet.getRange(2, 1, targetLastRow - 1, SALES_HEADERS.length).getValues();
      for (var k = 0; k < existingVals.length; k++) {
        var eid = String(existingVals[k][12] || "");
        var enumVal = String(existingVals[k][1] || "");
        if (eid) seenOrderIds[eid] = true;
        if (enumVal) seenOrderNums[enumVal] = true;
      }
    }

    var batchToWrite = [];
    var monthRows = rowsToArchiveByMonth[monthKey];
    for (var r = 0; r < monthRows.length; r++) {
      var cand = monthRows[r];
      var cid = String(cand[12] || "");
      var cnum = String(cand[1] || "");
      if ((cid && seenOrderIds[cid]) || (!cid && cnum && seenOrderNums[cnum])) {
        continue;
      }
      if (cid) seenOrderIds[cid] = true;
      if (cnum) seenOrderNums[cnum] = true;
      // Ensure Date cells serialize consistently
      var normalizedCand = cand.slice();
      if (normalizedCand[0] instanceof Date) {
        normalizedCand[0] = normalizedCand[0].toISOString();
      }
      batchToWrite.push(normalizedCand);
    }

    if (batchToWrite.length > 0) {
      targetSheet
        .getRange(targetLastRow + 1, 1, batchToWrite.length, SALES_HEADERS.length)
        .setValues(batchToWrite);
    }
  }

  // Only AFTER Workbook 2 write succeeds, wipe archived month rows from Workbook 1 SalesLedger
  salesSheet.getRange(2, 1, lastRow - 1, SALES_HEADERS.length).clearContent();
  if (remainingCurrentMonthRows.length > 0) {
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
  return {
    id: String(r[0] || ""),
    businessDate: normalizeDateKey_(r[1]),
    orderNumber: normalizeOrderNumber_(r[2], r[3]),
    orderSequence: Number(r[3] || 0),
    customerName: String(r[4] || ""),
    whatsappNumber: String(r[5] || ""),
    paymentMethod: String(r[6] || "UPI"),
    items: parsedItems,
    subtotal: Number(r[8] || 0),
    gstRate: Number(r[9] || 0),
    gstAmount: Number(r[10] || 0),
    total: Number(r[11] || 0),
    status: statusVal,
    createdAt: normalizeIsoString_(r[13]),
    completedAt: normalizeIsoString_(r[14]) || undefined,
    updatedAt: normalizeIsoString_(r[15]),
    notes: String(r[16] || "") || undefined,
    deleted: statusVal === "deleted",
    sheetSyncStatus: "synced",
  };
}

function writeFormattedTextRow_(sheet, rowIndex, colCount, rowValues) {
  if (sheet && typeof sheet.getRange === "function") {
    if (typeof sheet.getMaxRows === "function" && rowIndex > sheet.getMaxRows()) {
      sheet.insertRowAfter(Math.max(1, rowIndex - 1));
    }
    var textRange = sheet.getRange(rowIndex, 2, 1, 2);
    if (typeof textRange.setNumberFormat === "function") {
      textRange.setNumberFormat("@");
    }
    sheet.getRange(rowIndex, 1, 1, colCount).setValues([rowValues]);
    return;
  }
  sheet.appendRow(rowValues);
}

function appendFormattedTextRow_(sheet, colCount, rowValues) {
  if (sheet && typeof sheet.getLastRow === "function" && typeof sheet.getRange === "function") {
    var nextRow = Math.max(2, sheet.getLastRow() + 1);
    writeFormattedTextRow_(sheet, nextRow, colCount, rowValues);
    return;
  }
  sheet.appendRow(rowValues);
}

function writeLiveOrderRow_(sheet, rowIndex, rowValues) {
  writeFormattedTextRow_(sheet, rowIndex, LIVE_ORDER_HEADERS.length, rowValues);
}

function appendLiveOrderRow_(sheet, rowValues) {
  appendFormattedTextRow_(sheet, LIVE_ORDER_HEADERS.length, rowValues);
}

function liveOrderToRow_(o) {
  return [
    String(o.id || ""),
    normalizeDateKey_(o.businessDate) || String(o.businessDate || ""),
    normalizeOrderNumber_(o.orderNumber, o.orderSequence),
    Number(o.orderSequence || 0),
    String(o.customerName || ""),
    String(o.whatsappNumber || ""),
    String(o.paymentMethod || "UPI"),
    JSON.stringify(Array.isArray(o.items) ? o.items : []),
    Number(o.subtotal || 0),
    Number(o.gstRate || 0),
    Number(o.gstAmount || 0),
    Number(o.total || 0),
    String(o.status || "pending"),
    String(o.createdAt || ""),
    String(o.completedAt || ""),
    String(o.updatedAt || new Date().toISOString()),
    String(o.notes || ""),
  ];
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

  // Only roll forward chronologically so clock skew near midnight never reverts a reset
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
    var nowIso = new Date().toISOString();

    for (var i = 0; i < rows.length; i++) {
      var orderObj = rowToLiveOrder_(rows[i]);
      if (!orderObj.id) continue;
      if (orderObj.businessDate && orderObj.businessDate < todayKey) {
        if (orderObj.status === "completed") {
          appendSalesLedgerIfMissing_(orderObj);
        } else if (orderObj.status !== "deleted" && !orderObj.deleted) {
          archiveSheet.appendRow([
            nowIso,
            orderObj.businessDate,
            orderObj.id,
            orderObj.orderNumber,
            orderObj.customerName,
            orderObj.whatsappNumber,
            orderObj.paymentMethod,
            JSON.stringify(orderObj.items || []),
            orderObj.subtotal,
            orderObj.gstAmount,
            orderObj.total,
            String(orderObj.notes || ""),
          ]);
        }
      } else {
        keptRows.push(rows[i]);
      }
    }

    liveSheet.getRange(2, 1, lastRow - 1, LIVE_ORDER_HEADERS.length).clearContent();
    if (keptRows.length > 0) {
      liveSheet.getRange(2, 1, keptRows.length, LIVE_ORDER_HEADERS.length).setValues(keptRows);
    }
  }

  // Check if the month also rolled over -> archive finished month(s) to Workbook 2
  archiveCompletedMonthsIfNeeded_(todayKey, false);

  writeConfigMap_({ lastResetDate: todayKey });
  cfg = readConfigMap_();
  cfg.lastResetDate = todayKey;
  return cfg;
}

function getNextOrderSequence_(cfg) {
  var seq = parseInt(cfg.nextOrderSequence || "1", 10) || 1;
  var salesSheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
  if (salesSheet.getLastRow() > 1) {
    var nums = salesSheet.getRange(2, 2, salesSheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < nums.length; i++) {
      var parsed = parseInt(String(nums[i][0] || ""), 10);
      if (parsed >= seq) seq = parsed + 1;
    }
  }
  var liveSheet = getOrCreateSheet_(SHEETS.LIVE_ORDERS, LIVE_ORDER_HEADERS);
  if (liveSheet.getLastRow() > 1) {
    var seqs = liveSheet.getRange(2, 4, liveSheet.getLastRow() - 1, 1).getValues();
    for (var j = 0; j < seqs.length; j++) {
      var liveSeq = Number(seqs[j][0] || 0);
      if (liveSeq >= seq) seq = liveSeq + 1;
    }
  }
  var creditSheet = getOrCreateSheet_(SHEETS.CREDITS, CREDIT_HEADERS);
  if (creditSheet.getLastRow() > 1) {
    var creditSeqs = creditSheet.getRange(2, 4, creditSheet.getLastRow() - 1, 1).getValues();
    for (var k = 0; k < creditSeqs.length; k++) {
      var cSeq = Number(creditSeqs[k][0] || 0);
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
  return {
    id: String(r[0] || ""),
    businessDate: normalizeDateKey_(r[1]),
    orderNumber: normalizeOrderNumber_(r[2], r[3]),
    orderSequence: Number(r[3] || 0),
    customerName: String(r[4] || ""),
    whatsappNumber: String(r[5] || ""),
    items: parsedItems,
    subtotal: Number(r[7] || 0),
    gstRate: Number(r[8] || 0),
    gstAmount: Number(r[9] || 0),
    total: Number(r[10] || 0),
    createdAt: normalizeIsoString_(r[11]),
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
  return [
    String(c.id || ""),
    normalizeDateKey_(c.businessDate) || String(c.businessDate || ""),
    normalizeOrderNumber_(c.orderNumber, c.orderSequence),
    Number(c.orderSequence || 0),
    String(c.customerName || ""),
    String(c.whatsappNumber || ""),
    JSON.stringify(Array.isArray(c.items) ? c.items : []),
    Number(c.subtotal || 0),
    Number(c.gstRate || 0),
    Number(c.gstAmount || 0),
    Number(c.total || 0),
    String(c.createdAt || ""),
    String(c.updatedAt || new Date().toISOString()),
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
  var orderNumConflict = false;

  if (lastRow > 1) {
    var rows = creditSheet.getRange(2, 1, lastRow - 1, CREDIT_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var curr = rowToCreditEntry_(rows[i]);
      if (!curr.id) continue;
      if (curr.id === entry.id) {
        matchRowIndex = i + 2;
        existingEntry = curr;
      } else if (curr.orderNumber === entry.orderNumber) {
        orderNumConflict = true;
      }
      if (curr.orderSequence > maxSeq) maxSeq = curr.orderSequence;
    }
  }

  var saved = JSON.parse(JSON.stringify(entry));
  saved.businessDate = normalizeDateKey_(saved.businessDate) || normalizeDateKey_(new Date());
  saved.updatedAt = normalizeIsoString_(saved.updatedAt) || new Date().toISOString();

  var isDeleted = Boolean(saved.deleted) || saved.status === "deleted" || saved.status === "cleared";
  if (isDeleted) {
    saved.deleted = true;
    saved.status = saved.status === "cleared" ? "cleared" : "deleted";
    if (matchRowIndex > 0 && existingEntry) {
      if (existingEntry.updatedAt && saved.updatedAt < existingEntry.updatedAt) {
        return {
          credit: existingEntry,
          nextOrderSequence: getNextOrderSequence_(cfg),
          deleted: Boolean(existingEntry.deleted),
        };
      }
      writeFormattedTextRow_(creditSheet, matchRowIndex, CREDIT_HEADERS.length, creditEntryToRow_(saved));
    } else {
      appendFormattedTextRow_(creditSheet, CREDIT_HEADERS.length, creditEntryToRow_(saved));
    }
    var seqAfterDel = Math.max(getNextOrderSequence_(cfg), (saved.orderSequence || 0) + 1);
    writeConfigMap_({ nextOrderSequence: seqAfterDel });
    return { credit: saved, nextOrderSequence: seqAfterDel, deleted: true };
  }

  saved.status = "unpaid";
  saved.deleted = false;
  if (matchRowIndex > 0 && existingEntry) {
    if (existingEntry.updatedAt && saved.updatedAt < existingEntry.updatedAt) {
      saved = existingEntry;
    } else {
      writeFormattedTextRow_(creditSheet, matchRowIndex, CREDIT_HEADERS.length, creditEntryToRow_(saved));
    }
  } else {
    if (orderNumConflict || !saved.orderSequence) {
      var allocated = Math.max(maxSeq + 1, getNextOrderSequence_(cfg));
      saved.orderSequence = allocated;
      saved.orderNumber = formatPaddedOrderNumber_(allocated);
    }
    appendFormattedTextRow_(creditSheet, CREDIT_HEADERS.length, creditEntryToRow_(saved));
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
  var sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (var i = 0; i < rows.length; i++) {
    var c = rowToCreditEntry_(rows[i]);
    if (!c.id) continue;
    if (c.deleted && c.updatedAt) {
      var parsedMs = new Date(c.updatedAt).getTime();
      if (!isNaN(parsedMs) && parsedMs < sevenDaysAgoMs) {
        continue;
      }
    }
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

  if (lastRow > 1) {
    var rows = liveSheet.getRange(2, 1, lastRow - 1, LIVE_ORDER_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var curr = rowToLiveOrder_(rows[i]);
      if (!curr.id) continue;
      if (curr.id === order.id) {
        matchRowIndex = i + 2;
        existingOrder = curr;
      } else if (curr.orderNumber === order.orderNumber) {
        orderNumConflict = true;
      }
      if (curr.orderSequence > maxSeq) maxSeq = curr.orderSequence;
    }
  }

  var savedOrder = JSON.parse(JSON.stringify(order));
  savedOrder.businessDate = normalizedOrderDate || effectiveDate;
  savedOrder.updatedAt = normalizeIsoString_(savedOrder.updatedAt) || new Date().toISOString();

  if (savedOrder.deleted || savedOrder.status === "deleted") {
    savedOrder.status = "deleted";
    savedOrder.deleted = true;
    if (matchRowIndex > 0 && existingOrder) {
      if (existingOrder.updatedAt && savedOrder.updatedAt < existingOrder.updatedAt) {
        return {
          order: existingOrder,
          nextOrderSequence: getNextOrderSequence_(cfg),
          deleted: existingOrder.status === "deleted",
        };
      }
      writeLiveOrderRow_(liveSheet, matchRowIndex, liveOrderToRow_(savedOrder));
    } else {
      appendLiveOrderRow_(liveSheet, liveOrderToRow_(savedOrder));
    }
    var seqAfterDelete = Math.max(getNextOrderSequence_(cfg), (savedOrder.orderSequence || 0) + 1);
    writeConfigMap_({ nextOrderSequence: seqAfterDelete });
    return { order: savedOrder, nextOrderSequence: seqAfterDelete, deleted: true };
  }

  if (matchRowIndex > 0 && existingOrder) {
    if (existingOrder.updatedAt && savedOrder.updatedAt < existingOrder.updatedAt) {
      savedOrder = existingOrder;
    } else {
      writeLiveOrderRow_(liveSheet, matchRowIndex, liveOrderToRow_(savedOrder));
    }
  } else {
    if (orderNumConflict || !savedOrder.orderSequence) {
      var allocatedSeq = Math.max(maxSeq + 1, getNextOrderSequence_(cfg));
      savedOrder.orderSequence = allocatedSeq;
      savedOrder.orderNumber = formatPaddedOrderNumber_(allocatedSeq);
    }
    appendLiveOrderRow_(liveSheet, liveOrderToRow_(savedOrder));
  }

  var nextSeq = Math.max(getNextOrderSequence_(cfg), (savedOrder.orderSequence || 0) + 1);
  writeConfigMap_({ nextOrderSequence: nextSeq });

  if (savedOrder.status === "completed") {
    appendSalesLedgerIfMissing_(savedOrder);
  }

  return { order: savedOrder, nextOrderSequence: nextSeq };
}

function upsertMenuItems_(items) {
  var menuSheet = getOrCreateSheet_(SHEETS.MENU, MENU_HEADERS);
  var lastRow = menuSheet.getLastRow();
  var existingById = {};
  if (lastRow > 1) {
    var rows = menuSheet.getRange(2, 1, lastRow - 1, MENU_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var id = String(rows[i][0] || "");
      if (id) {
        existingById[id] = {
          rowIndex: i + 2,
          updatedAt: rows[i][7] instanceof Date ? rows[i][7].toISOString() : String(rows[i][7] || ""),
        };
      }
    }
  }

  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    if (!item || !item.id) continue;
    var rowData = [
      String(item.id),
      String(item.name || ""),
      String(item.description || ""),
      Number(item.price || 0),
      Boolean(item.available),
      Boolean(item.isFrequent),
      String(item.createdAt || new Date().toISOString()),
      String(item.updatedAt || new Date().toISOString()),
      Boolean(item.deleted),
      String(item.category || ""),
    ];
    var existing = existingById[item.id];
    if (existing) {
      if (!existing.updatedAt || rowData[7] >= existing.updatedAt) {
        menuSheet.getRange(existing.rowIndex, 1, 1, MENU_HEADERS.length).setValues([rowData]);
      }
    } else {
      menuSheet.appendRow(rowData);
    }
  }
}

function readAllMenuItems_() {
  var menuSheet = getOrCreateSheet_(SHEETS.MENU, MENU_HEADERS);
  var lastRow = menuSheet.getLastRow();
  if (lastRow <= 1) return [];
  var colCount = Math.min(MENU_HEADERS.length, Math.max(9, menuSheet.getLastColumn()));
  var rows = menuSheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  return rows.map(function (r) {
    return {
      id: String(r[0] || ""),
      name: String(r[1] || ""),
      description: String(r[2] || ""),
      price: Number(r[3] || 0),
      available: r[4] === true || String(r[4]).toLowerCase() === "true",
      isFrequent: r[5] === true || String(r[5]).toLowerCase() === "true",
      createdAt: r[6] instanceof Date ? r[6].toISOString() : String(r[6] || ""),
      updatedAt: r[7] instanceof Date ? r[7].toISOString() : String(r[7] || ""),
      deleted: r[8] === true || String(r[8]).toLowerCase() === "true",
      category: colCount >= 10 ? String(r[9] || "").trim() : "",
    };
  });
}

function upsertFavouriteCustomers_(items) {
  var favSheet = getOrCreateSheet_(SHEETS.FAVOURITES, FAVOURITES_HEADERS);
  var lastRow = favSheet.getLastRow();
  var existingById = {};
  if (lastRow > 1) {
    var rows = favSheet.getRange(2, 1, lastRow - 1, FAVOURITES_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var id = String(rows[i][0] || "");
      if (id) {
        existingById[id] = {
          rowIndex: i + 2,
          updatedAt: rows[i][4] instanceof Date ? rows[i][4].toISOString() : String(rows[i][4] || ""),
        };
      }
    }
  }

  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    if (!item || !item.id) continue;
    var rowData = [
      String(item.id),
      String(item.name || ""),
      String(item.whatsappNumber || ""),
      String(item.createdAt || new Date().toISOString()),
      String(item.updatedAt || new Date().toISOString()),
      Boolean(item.deleted),
    ];
    var existing = existingById[item.id];
    if (existing) {
      if (!existing.updatedAt || rowData[4] >= existing.updatedAt) {
        favSheet.getRange(existing.rowIndex, 1, 1, FAVOURITES_HEADERS.length).setValues([rowData]);
      }
    } else {
      favSheet.appendRow(rowData);
    }
  }
}

function readAllFavouriteCustomers_() {
  var favSheet = getOrCreateSheet_(SHEETS.FAVOURITES, FAVOURITES_HEADERS);
  var lastRow = favSheet.getLastRow();
  if (lastRow <= 1) return [];
  var rows = favSheet.getRange(2, 1, lastRow - 1, FAVOURITES_HEADERS.length).getValues();
  return rows.map(function (r) {
    return {
      id: String(r[0] || ""),
      name: String(r[1] || ""),
      whatsappNumber: String(r[2] || ""),
      createdAt: r[3] instanceof Date ? r[3].toISOString() : String(r[3] || ""),
      updatedAt: r[4] instanceof Date ? r[4].toISOString() : String(r[4] || ""),
      deleted: r[5] === true || String(r[5]).toLowerCase() === "true",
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
    if (o.id) list.push(o);
  }
  return list;
}

function mapSalesRowsToObjects_(values) {
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!r[0] && !r[1]) continue;
    var parsedItems = [];
    try {
      parsedItems = JSON.parse(r[11] || "[]");
    } catch (_) {
      parsedItems = [];
    }
    rows.push({
      timestamp: r[0] instanceof Date ? r[0].toISOString() : String(r[0] || ""),
      orderNumber: String(r[1] || ""),
      customerName: String(r[2] || ""),
      whatsappNumber: String(r[3] || ""),
      paymentMethod: String(r[4] || ""),
      itemizedList: String(r[5] || ""),
      quantities: String(r[6] || ""),
      subtotal: Number(r[7] || 0),
      gst: Number(r[8] || 0),
      total: Number(r[9] || 0),
      gstRate: Number(r[10] || 0),
      items: parsedItems,
      notes: String(r[13] || "") || undefined,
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
    var colCount = Math.min(SALES_HEADERS.length, lastCol);
    var values = sh.getRange(2, 1, lastRow - 1, colCount).getValues();
    var parsed = mapSalesRowsToObjects_(values);
    for (var j = 0; j < parsed.length; j++) {
      combined.push(parsed[j]);
    }
  }

  return { ok: true, rows: combined, needsArchiveWorkbook: false };
}

function buildSyncPayload_(businessDate) {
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
    syncVersion: 10,
    businessDate: String(businessDate || cfg.lastResetDate || ""),
    lastResetDate: String(cfg.lastResetDate || ""),
    nextOrderSequence: nextSeq,
    liveOrders: readAllLiveOrders_(),
    unpaidCredits: readAllCredits_(),
    menuItems: readAllMenuItems_(),
    favouriteCustomers: readAllFavouriteCustomers_(),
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
      whatsappPreviewUrl: cfg.whatsappPreviewUrl !== undefined ? cfg.whatsappPreviewUrl : undefined,
      siteBaseUrl: cfg.siteBaseUrl !== undefined ? cfg.siteBaseUrl : undefined,
      spooApiKey: cfg.spooApiKey !== undefined ? cfg.spooApiKey : undefined,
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
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var action = body.action || "legacy_sale";

    if (action === "upsert_order") {
      var res = upsertLiveOrder_(body.order || {}, body.businessDate);
      return jsonResponse_({
        ok: true,
        syncVersion: 10,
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
        syncVersion: 10,
        credit: creditRes.credit,
        nextOrderSequence: creditRes.nextOrderSequence,
        deleted: Boolean(creditRes.deleted),
      });
    }

    if (action === "upsert_menu") {
      upsertMenuItems_(Array.isArray(body.items) ? body.items : body.item ? [body.item] : []);
      return jsonResponse_({ ok: true, menuItems: readAllMenuItems_() });
    }

    if (action === "upsert_favourites") {
      upsertFavouriteCustomers_(Array.isArray(body.items) ? body.items : body.item ? [body.item] : []);
      return jsonResponse_({ ok: true, favouriteCustomers: readAllFavouriteCustomers_() });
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
        if (incomingCfg.whatsappPreviewUrl !== undefined) {
          updates.whatsappPreviewUrl = incomingCfg.whatsappPreviewUrl;
        }
        if (incomingCfg.siteBaseUrl !== undefined) {
          updates.siteBaseUrl = incomingCfg.siteBaseUrl;
        }
        if (incomingCfg.spooApiKey !== undefined) {
          updates.spooApiKey = incomingCfg.spooApiKey;
        }
        if (Array.isArray(incomingCfg.menuCategories)) {
          updates.menuCategories = JSON.stringify(incomingCfg.menuCategories);
        }
        if (incomingCfg.nextOrderSequence !== undefined) {
          var currentNext = getNextOrderSequence_(cfg);
          updates.nextOrderSequence = Math.max(currentNext, Number(incomingCfg.nextOrderSequence) || 1);
        }
        updates.configUpdatedAt = incomingCfg.configUpdatedAt || new Date().toISOString();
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

    if (action === "push_all") {
      var bDate = body.businessDate;
      rolloverIfNeeded_(bDate);
      if (Array.isArray(body.menuItems) && body.menuItems.length > 0) {
        upsertMenuItems_(body.menuItems);
      }
      if (Array.isArray(body.favouriteCustomers) && body.favouriteCustomers.length > 0) {
        upsertFavouriteCustomers_(body.favouriteCustomers);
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

    appendSalesLedgerIfMissing_(body);
    return jsonResponse_({ ok: true, orderNumber: String(body.orderNumber || "") });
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
        syncVersion: 10,
      });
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
      var targetNum = targetLower.replace(/^0+/, "");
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
      };
      var isMatch = function (candId, candNum) {
        if (candId && String(candId).trim().toLowerCase() === targetLower) return true;
        if (candNum) {
          var cn = String(candNum).trim().replace(/^#/, "").toLowerCase();
          var cnStripped = cn.replace(/^0+/, "");
          if (cn === targetLower || (targetNum && cnStripped === targetNum)) return true;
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
        var sVals = salesSheet.getRange(2, 1, salesSheet.getLastRow() - 1, SALES_HEADERS.length).getValues();
        for (var si = 0; si < sVals.length; si++) {
          var sNum = normalizeOrderNumber_(sVals[si][1]);
          var sId = String(sVals[si][12] || "");
          if (isMatch(sId, sNum)) {
            var mappedSale = mapSalesRowsToObjects_([sVals[si]])[0];
            return jsonResponse_({
              ok: true,
              found: true,
              config: cfgPayload,
              order: {
                id: sId || "sheet_" + sNum,
                businessDate: normalizeDateKey_(mappedSale.timestamp),
                orderNumber: sNum,
                orderSequence: parseInt(sNum, 10) || 0,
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
          if (isMatch(null, ar.orderNumber)) {
            var aNum = normalizeOrderNumber_(ar.orderNumber);
            return jsonResponse_({
              ok: true,
              found: true,
              config: cfgPayload,
              order: {
                id: "archive_" + aNum,
                businessDate: normalizeDateKey_(ar.timestamp),
                orderNumber: aNum,
                orderSequence: parseInt(aNum, 10) || 0,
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

    // Default "list": Workbook 1 current-month SalesLedger (for Order History + Daily/Weekly Analytics)
    var sheet = getOrCreateSheet_(SHEETS.SALES, SALES_HEADERS);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse_({ ok: true, rows: [] });
    }

    var values = sheet.getRange(2, 1, lastRow - 1, SALES_HEADERS.length).getValues();
    return jsonResponse_({ ok: true, rows: mapSalesRowsToObjects_(values) });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}
