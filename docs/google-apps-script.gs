/**
 * Chumuk Cafe — Google Sheets Backend Ledger Script (Google Apps Script)
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Paste this code into Code.gs and save.
 * 3. Click Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 4. Copy the Web app URL and paste it into the Chumuk Cafe app Settings page.
 */

var SHEET_NAME = "SalesLedger";
var HEADERS = [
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
  "Items JSON"
];

function getOrCreateSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var sheet = getOrCreateSheet_();
    var orderNumber = String(body.orderNumber || "");

    // Prevent duplicate rows if client retries the same completed order
    var lastRow = sheet.getLastRow();
    if (lastRow > 1 && orderNumber) {
      var existingOrders = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
      for (var i = 0; i < existingOrders.length; i++) {
        if (String(existingOrders[i][0]) === orderNumber) {
          return jsonResponse_({ ok: true, duplicate: true, orderNumber: orderNumber });
        }
      }
    }

    sheet.appendRow([
      body.timestamp || new Date().toISOString(),
      orderNumber,
      String(body.customerName || ""),
      String(body.whatsappNumber || ""),
      String(body.paymentMethod || ""),
      String(body.itemizedList || ""),
      String(body.quantities || ""),
      Number(body.subtotal || 0),
      Number(body.gst || 0),
      Number(body.total || 0),
      Number(body.gstRate || 0),
      JSON.stringify(body.items || [])
    ]);

    return jsonResponse_({ ok: true, orderNumber: orderNumber });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || "list";
    if (action === "ping") {
      return jsonResponse_({ ok: true, sheetName: SHEET_NAME });
    }

    var sheet = getOrCreateSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse_({ ok: true, rows: [] });
    }

    var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    var rows = values.map(function (r) {
      var parsedItems = [];
      try {
        parsedItems = JSON.parse(r[11] || "[]");
      } catch (_) {
        parsedItems = [];
      }
      return {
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
        items: parsedItems
      };
    });

    return jsonResponse_({ ok: true, rows: rows });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
