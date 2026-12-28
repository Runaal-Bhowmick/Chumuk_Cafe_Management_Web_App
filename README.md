# ☕ Chumuk Cafe — POS, Billing & Cloud Ledger PWA

An installable Progressive Web App (PWA) built for **Chumuk Cafe** — designed for mobile phones, tablets, and counter laptops. Manage live counter orders, customer credit accounts (**Unpaid Credits**), digital GST WhatsApp invoices, menu availability, multi-device Google Sheets synchronization, automated 12:00 AM resets, and monthly/yearly analytics from one fast app.

> **Live App:** `https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App/`  
> ☕ *Made By Runaal For Chumuk*

---

## 📱 Mobile Showcase (Phone View)

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-login.png" width="210" alt="Phone Login Screen" /><br />
      <strong>Opening Intro &amp; Login</strong>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-home.png" width="210" alt="Phone Home Dashboard" /><br />
      <strong>Home Dashboard &amp; Sales</strong>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-drawer.png" width="210" alt="Phone Hamburger Menu" /><br />
      <strong>Global Slide-Out Menu</strong>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-new-order.png" width="210" alt="Phone New Order Unpaid Option" /><br />
      <strong>Add to Cart &amp; Unpaid Credit</strong>
    </td>
  </tr>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-orders.png" width="210" alt="Phone Pending Orders Live Editing" /><br />
      <strong>Live Pending Order Edits</strong>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-invoice.png" width="210" alt="Phone Digital GST WhatsApp Invoice" /><br />
      <strong>GST Invoice &amp; WhatsApp</strong>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-credits.png" width="210" alt="Phone Unpaid Credits Customer Card" /><br />
      <strong>Unpaid Credits Ledger</strong>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/phone-business-closed.png" width="210" alt="Phone Business Closed Mode" /><br />
      <strong>Close / Open Business Mode</strong>
    </td>
  </tr>
</table>

---

## ✨ Complete Feature Guide

### 1. Opening Animation & Staff/Admin Login
* **Custom Branded Splash:** Every fresh launch plays the signature two-tone *"Chumuk"* brush reveal animation and loading bar, sliding smoothly into `"☕ Made By Runaal For Chumuk"`.
* **Protected Access:** Built-in login gate with configurable username and password (defaults: `admin` / `chumuk@cafe`) plus a **"Keep me signed in on this device"** option and instant **Log Out** button in Settings and the Hamburger Menu.

### 2. Permanent Header, Mobile Tab Bar & Home Dashboard
* **Always-Visible Header:** Every screen keeps the left **Hamburger Menu**, centered **Chumuk Logo** (logo-only or logo + text configurable in Settings), and right **Home** button.
* **Smooth Slide-Out Hamburger Menu:** Rounded navigation drawer with live count badges for active **Orders & Billing** and **Unpaid Credits**, quick **Close/Open Business** switch, and **Log Out**.
* **Mobile Bottom Tab Bar:** One-thumb navigation on phones between **Home**, **Orders** (with live pending badge), **New order**, **Menu**, and **More**.
* **Running Sales Total & Quick Actions:** Shows real-time daily revenue (`₹`), completed order count, next continuous Order ID, pending queue count, **Global Search Bar** at the top, and three quick action cards (**New Order**, **Orders & Billing**, **Add Items**).

### 3. Open Business / Close Business Mode
* **Pause Sync & Counter When Closed:** Toggle **Close Business** (with confirmation) from Home, the Hamburger Menu, or Settings when shutting the cafe for the night:
  * Flushes any unsynced orders or edits to Google Sheets before sleeping.
  * Stops continuous 4-second live background polling across devices so zero unnecessary Apps Script requests run overnight.
  * Locks counter ordering, billing edits, and catalog changes until you tap **Open Business**.
* **Backend Automation Keeps Running:** Even while Business is Closed, the **12:00 AM nightly reset**, month-end **Workbook 2 archiving**, **Order History**, **Analytics**, and required Google Sheets updates remain active.

### 4. Menu Manager & Frequent Daily Staples
* Add, edit, and remove menu dishes with **Name**, **Price (`₹`)**, and **Description**.
* **Available / Sold Out Switch:** Temporarily gray out and block ordering for out-of-stock dishes without deleting them.
* **Mark Frequent Items:** Tag everyday counter staples (Tea, Cigarettes, Fries) so they appear automatically whenever starting a new order.

### 5. Interactive Ordering, Favourites & Unpaid Credit Toggle
* **Smart Recommendations & Live Search:** Shows Frequent Items immediately before typing; typing switches instantly to matching items (Sold Out items stay disabled).
* **Immediate `+` / `-` Quantity Controls** right on every item card and inside the live cart.
* **Continuous Sequential Order IDs:** Zero-padded 6-digit Order IDs (`#000001`, `#000002`, ...) continue seamlessly across days and months.
* **Favourites Dropdown:** Pick saved regular customers (managed in the **Favourites** page) from a dropdown to pre-fill **Customer Name** and **WhatsApp Number** in one tap.
* **Customization Notes:** Optional note field (e.g., *"Less sugar chai, extra spicy"*) carried onto pending cards, invoices, WhatsApp bills, credits, and Google Sheets.
* **Payment Method + Unpaid Option:**
  * Choose **UPI**, **Cash**, or **Both** for normal counter orders (`Pending Payment` queue).
  * Tick **Unpaid (Customer Credit / Pay Later)** for credit customers to log directly into their **Unpaid Credits** card instead of the daily queue.
* **Hold-to-Confirm Safety:** Large **Hold** confirmation button prevents accidental order submissions during rush hours, paired with smooth bottom balloon toast notifications.

### 6. Unpaid Credits (Customer Pay-Later Book)
* Accessible directly from **Hamburger Menu → Unpaid Credits**.
* **One Card per Customer:** Multiple credit visits by the same customer (grouped by WhatsApp number) automatically combine under **one card** showing total visits, item count, and live **Total Due (`₹`)**.
* **Expandable Multi-Day Breakdown:** Tap any customer card to view every credit visit with its exact **Day of Week, Date, and Time** (e.g., `Monday, 28 Dec 2026, 12:13 pm`), order `#`, and customization notes.
* **Partial Day Repayment (`+` / `-` & Delete Day):** Adjust quantities with **`+` / `-`** or remove an entire repaid visit with **`Delete Day`**. Totals recalculate automatically across the entry, customer card, app total, and the Google Sheet (`UnpaidCredits`).
* **Send via WhatsApp:** Sends a complete multi-day itemized WhatsApp credit statement showing every date/day/time and remaining balance.
* **Cleared Button:** Settles the customer's credit balance (with confirmation and an optional toggle to also record the collected payment in today's Sales Ledger via `UPI`, `Cash`, or `Both`).
* **Survives Midnight Resets:** Unpaid credit records persist across days and months until repaid or cleared.

### 7. Active Orders, Live Modification & WhatsApp GST Invoicing
* **Pending Payment & Completed Payment Tabs** searchable by customer name, WhatsApp number, or Order `#`.
* **Expandable Pending Cards:** Adjust item quantities (`+` / `-`), remove items, add new available dishes on the spot, edit **Customer Name**, **WhatsApp Number**, **Customization Notes**, switch **Payment Method**, or **Delete Order**.
* **Digital GST Invoice & WhatsApp Billing:** Tap **Complete Payment** for a scrollable itemized invoice (`Subtotal`, configurable `GST %`, `Grand Total`), preview the pre-filled WhatsApp bill, tap **Send via WhatsApp** to open the customer's WhatsApp chat, and hold **Mark as Paid** to complete the order and log it to Google Sheets.

### 8. Multi-Device Sync, Nightly 12 AM Reset & 2-Workbook Analytics
* **Instant Multi-Tab & Multi-Device Sync:** Same-browser tabs sync via `BroadcastChannel`; phones and laptops stay synced via Google Sheets (`MenuItems`, `FavouriteCustomers`, `LiveOrders`, `UnpaidCredits`, and `AppConfig`).
* **12:00 AM Daily Reset:** Automatically clears **Orders & Billing** every night at midnight (saving paid bills in `SalesLedger` and backing up unpaid counter orders to `MidnightArchive`), while preserving **Unpaid Credits**.
* **Order History & 2-Workbook Analytics:**
  * **Workbook 1 (`SalesLedger`):** Powers **Order History** (current month) plus **Daily** and **Weekly** Analytics, then automatically archives finished months into **Workbook 2** at month-end and clears Workbook 1.
  * **Workbook 2 (Monthly Archive Tabs e.g. `Dec 2026`):** Powers **Monthly** and **Yearly** Analytics views without slowing down daily counter operations.
* **Offline PWA + JSON Backup:** Works installably as a phone/desktop PWA with local storage persistence and full **Export / Import JSON Backup** in Settings.

---

## ⚙️ Quick Google Sheets Setup

1. Create **Workbook 1** (Live Sync & Current Month) and **Workbook 2** (Monthly/Yearly Archive) in the same Google account.
2. In Workbook 1, open **Extensions → Apps Script**, paste [`docs/google-apps-script.gs`](docs/google-apps-script.gs) (or copy it from **Settings → Copy Code.gs Script** inside the app) into `Code.gs`, and click **Save**.
3. Click **Deploy → New deployment** (or **Manage deployments → Edit → New version** when updating) → **Web app** → Execute as **Me**, Who has access **Anyone**, and authorize permissions.
4. In the app's **Settings** page, paste Workbook 1's `/exec` URL and Workbook 2's Sheet URL/ID, click **Save Settings**, and run **Test Connection**.
5. Tap **Copy Sync Link for Other Devices** in Settings and open that link on other phones/laptops to auto-connect them before installing the PWA.

---

## 📄 License

MIT License — see [`LICENSE`](LICENSE).
