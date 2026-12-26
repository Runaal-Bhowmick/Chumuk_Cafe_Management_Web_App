import type { Order, SheetLedgerRow } from "./types";

export const GOOGLE_APPS_SCRIPT_CODE = `/**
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
}`;

export function buildSheetPayload(order: Order) {
  const itemizedList = order.items
    .map((item) => `${item.name} (${item.quantity})`)
    .join(", ");
  const totalQuantity = order.items.reduce((acc, item) => acc + item.quantity, 0);
  const quantitiesBreakdown = order.items
    .map((item) => `${item.name}: ${item.quantity}`)
    .join(" | ");

  return {
    timestamp: order.completedAt || order.createdAt || new Date().toISOString(),
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    whatsappNumber: order.whatsappNumber,
    paymentMethod: order.paymentMethod,
    itemizedList,
    quantities: `Total ${totalQuantity} (${quantitiesBreakdown})`,
    subtotal: order.subtotal,
    gst: order.gstAmount,
    total: order.total,
    gstRate: order.gstRate,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  };
}

export async function syncOrderToSheet(
  scriptUrl: string,
  order: Order
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Google Sheets Web App URL not configured" };
  }

  try {
    // Use text/plain to avoid CORS preflight failures on Google Apps Script Web Apps
    const res = await fetch(trimmed, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(buildSheetPayload(order)),
    });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }

    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (data && data.ok === false) {
      return { ok: false, error: data.error || "Apps Script returned error" };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error syncing to Google Sheet",
    };
  }
}

export async function fetchOrdersFromSheet(
  scriptUrl: string
): Promise<{ ok: boolean; rows: SheetLedgerRow[]; error?: string }> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return { ok: false, rows: [], error: "Google Sheets Web App URL not configured" };
  }

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "list");
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      return { ok: false, rows: [], error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      rows?: SheetLedgerRow[];
      error?: string;
    };
    if (!data || data.ok === false) {
      return {
        ok: false,
        rows: [],
        error: data?.error || "Failed to read Google Sheet rows",
      };
    }
    return { ok: true, rows: Array.isArray(data.rows) ? data.rows : [] };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : "Failed to connect to Google Sheet",
    };
  }
}

export async function testSheetConnection(
  scriptUrl: string
): Promise<{ ok: boolean; message: string }> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return { ok: false, message: "Enter your Google Apps Script Web App URL first." };
  }

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "ping");
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      return { ok: false, message: `Server responded with HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      sheetName?: string;
      error?: string;
    };
    if (data && data.ok) {
      return {
        ok: true,
        message: `Connected to sheet "${data.sheetName || "SalesLedger"}"`,
      };
    }
    return { ok: false, message: data?.error || "Unexpected response from Apps Script" };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Unable to reach Google Apps Script URL",
    };
  }
}
