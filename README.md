# ☕ Chumuk Cafe — POS, Billing & Cloud Ledger PWA

An installable Progressive Web App (PWA) built for **Chumuk Cafe** — crafted for phones, tablets, and counter laptops. Manage live counter orders, customer credit accounts (**Unpaid Credits**), UPI QR & clickable Digital E-Bills, categorized menus, multi-device Google Sheets synchronization, automated 12:00 AM resets, and monthly/yearly analytics from one fast app.

> **Live App:** `https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App/`  
> **Public Menu Showcase:** [`preview.html`](public/preview.html) (`https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App/preview.html`)  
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

## ✨ Feature Highlights

### 1. Opening Splash & Protected Access
* **Animated Brand Intro:** Every fresh launch plays the signature two-tone *"Chumuk"* brush-reveal animation and loading bar, transitioning smoothly into `"☕ Made By Runaal For Chumuk"`.
* **Login Gate & Developer Bypass:** Protects counter operations with configurable staff credentials (defaults: `admin` / `chumuk@cafe`), password updates saved strictly in Google Sheets (requires verifying the previous password), and an instant **Log Out** option.
* **Password-Locked Settings:** Accessing the **Settings** tab prompts for your password before revealing configuration, sync URLs, API keys, or Danger Zone tools, with a one-tap **Lock Settings** button.

### 2. Responsive Shell, Circular Theme Reveal & Animated UI
* **Permanent Header & Dark Mode Wave:** Keeps the **Morphing Hamburger-to-Cross (`✕`)** drawer toggle on the left, centered **Chumuk Logo** (logo-only or logo + text toggleable in Settings), and an expanding **Circular Light / Dark Mode Reveal** button on the right.
* **Gliding Tab Indicators:** Both the mobile bottom navigation bar (**Home**, **Orders**, **New order**, **Menu**, **More**) and the rounded slide-out drawer highlight active pages with a smooth sliding pill transition (**Tab Pill Glide**) and live counts.
* **2×2 Home Action Grid & Live Counters:** Features a global dish search bar, real-time sales ledger hero card, **Animated Number Counters** across **Home** and **Analytics**, and four uniform quick-action cards (**New Order**, **Orders & Billing**, **Add Items**, **Unpaid Credits**).
* **5-Second Undo Dock & Balloon Pop-Ups:** Confirmations appear as smooth bottom balloon notifications, while deleting a pending order, menu item, category, favourite customer, or credit entry reveals a 5-second **Undo** bar with a live countdown line before pushing changes to Google Sheets.

### 3. Open Business / Close Business Control
* **Zero-Noise Night Mode:** Toggle **Close Business** (with confirmation) from Home, the Hamburger Menu, or Settings when closing the counter:
  * Flushes pending edits to Google Sheets before pausing.
  * Stops 4-second live background polling so zero unnecessary sync traffic runs while shut.
  * Locks counter ordering, billing, and catalog edits until reopened.
* **Uninterrupted Midnight Automation:** Even while Closed, the **12:00 AM daily reset**, month-end **Workbook 2 archiving**, **Order History**, and **Analytics** remain ready.

### 4. Categorized Menu Manager & Regular Favourites
* **Menu Categories & Staples:** Organize items into custom categories (**Hot Fries & Chips**, **Noodles**, **Signature Tea**, **Wraps**, **Momo**, **Burger**, plus add/rename/delete categories), toggle **Available / Sold Out** status, and star daily frequent items.
* **Structured Item & Customer IDs:** Auto-generates clean sequential IDs (`CHMK-MENU-ID-001` for dishes, `CHMK-FAV-001` for saved regulars) and physically removes deleted entries from Google Sheets instead of leaving inactive rows behind.
* **Favourites Customer Directory:** Manage regular daily customers so counter staff can pre-fill **Customer Name** and **WhatsApp Number** from a single dropdown during checkout.

### 5. Fast Order Entry, Notes & Payment Flexibility
* **Instant Search & Category Filter:** Browse **Frequent**, **All**, or category tabs cleanly, with one-tap `+` / `-` cart controls and automatic Subtotal + GST calculation.
* **Optional WhatsApp & Customization Notes:** WhatsApp number input is optional for quick walk-in bills, while **Customization Notes** follow the order onto cards, invoices, WhatsApp bills, credits, and Google Sheets.
* **Continuous `CHMK` Order Numbers:** Formats orders as `CHMK-DDMMYY-000001` (`CHMK-010127-000001`, synced across devices and manually adjustable in Settings).
* **Payment Options & Hold-to-Confirm:** Pick **UPI**, **Cash**, or **Both**, or tick **Unpaid (Customer Credit / Pay Later)** to send directly to **Unpaid Credits**. A large **Hold** button guards against accidental order creation.

### 6. Pending Orders, Live Edits & Credit Conversion
* **Pending Payment & Completed Tabs:** Search orders cleanly by customer name, phone number, or Order ID.
* **Full In-Place Modification:** Expand any pending card to adjust quantities, add dishes, edit **Customer Name**, **WhatsApp Number**, **Notes**, switch between **UPI / Cash / Both**, **Convert to Unpaid Credit** on the spot, or **Delete** (with 5-second Undo).
* **Scrollable Invoice Modal & WhatsApp Dispatch:** Opens an itemized summary with **Open Printable E-Bill / Save PDF**, pre-formatted WhatsApp billing preview, one-tap **Send via WhatsApp**, and a large hold-to-confirm **Mark as Paid** button.

### 7. Customer Digital E-Bill (`/invoice/[id]`), Direct UPI Pay & Marquee
* **Dedicated Customer E-Bill Page:** Opens any live, archived, or credit order in a clean, print-ready digital receipt featuring the continuous looping *"Chumuk"* brush banner, customer metadata, itemized table (`Rate`, `Qty`, `Total`), **CGST / SGST** tax breakup, and **Grand Total**.
* **Pay Now Button & Inline Dynamic QR Code:** When a UPI VPA is configured in Settings (stored strictly in Google Sheets `AppConfig`), automatically builds a standard `upi://pay?...&am=<GrandTotal>&cu=INR` URI linked to a **`Pay Now`** button and renders an inline scannable QR code on screen and printed PDFs.
* **Customizable Scrolling Marquee Strip:** Displays a smooth footer ticker banner directly above the **Follow on Instagram** and **Rate Us on Google** links (configurable from App Settings with pause-on-hover and clean print fallback).
* **WhatsApp Open Graph Showcase & `spoo.me` Shortener:** Uses [`public/preview.html`](public/preview.html) as a standalone categorized menu showcase with Open Graph logo tags, paired with automatic link shortening via **`spoo.me`** (supports 1 Primary + 2 Fallback API keys stored solely in Google Sheets) for WhatsApp bills, credit statements, and device sync links.

### 8. Unpaid Credits (Multi-Day Pay-Later Ledger)
* **Customer-Grouped Ledger (`CHMK-UC-001`):** Automatically merges repeat pay-later visits per customer into one expandable card showing visit count, total items, and live **Total Due (`₹`)**.
* **Day-by-Day Repayment Controls:** View every visit's **Day of Week, Date & Time**, adjust item quantities with `+` / `-`, or remove repaid visits with **Delete Day** (plus 5-second Undo), recalculating balances in real time across the app and Google Sheet.
* **WhatsApp Credit Statement & Settlement:** Send complete itemized multi-day statements on WhatsApp and mark accounts **Cleared** (with optional recording into today's Sales Ledger as `UPI`, `Cash`, or `Both`).
* **Reset-Safe:** Unlike daily counter queues, **Unpaid Credits** never clear at midnight or month-end and are only removed manually.

### 9. 2-Workbook Cloud Sync, 12 AM Reset, Danger Zone & Analytics
* **Real-Time Cross-Device Sync:** Combines instant same-browser tab sync (`BroadcastChannel`) with 2-Workbook Google Sheets synchronization (`Sync v15` in [`docs/google-apps-script.gs`](docs/google-apps-script.gs)) and **GSheet-Only Secrets** (API keys, updated login passwords, and UPI VPA stay strictly in `AppConfig`, never saved in browser storage or GitHub code).
* **12:00 AM Rollover & Month-End Archiver:** Moves finished counter sales cleanly to `SalesLedger` (`DD/MM/YY - HH:MM` format), archives any unfinished unpaid pending bills into `MidnightArchive`, and shifts past months automatically to monthly tabs (e.g., `Dec 2026`) in **Workbook 2**.
* **Daily, Weekly, Monthly & Yearly Analytics:** Workbook 1 powers **Order History** plus Daily/Weekly metrics; Workbook 2 powers Monthly/Yearly analytics without slowing daily operations.
* **Password-Protected Danger Zone & Offline Backup:** Includes password-verified **Clear All Orders**, **Reset Entire Workbook 1**, and **Export / Import JSON Backup** tools in Settings.

---

## ⚙️ Quick Google Sheets Setup (`Sync v15`)

1. Create **Workbook 1** (Live Sync & Current Month) and **Workbook 2** (Monthly/Yearly Archive) in the same Google account.
2. In Workbook 1, open **Extensions → Apps Script**, paste [`docs/google-apps-script.gs`](docs/google-apps-script.gs) (or copy from **Settings → Copy Code.gs Script** inside the app) into `Code.gs`, and click **Save**.
3. Click **Deploy → New deployment** (or **Manage deployments → Edit → New version** when updating) → **Web app** → Execute as **Me**, Who has access **Anyone**, and authorize permissions.
4. Unlock **Settings** inside the app (`admin` / `chumuk@cafe`), paste Workbook 1's `/exec` URL and Workbook 2's Sheet URL/ID, configure your **`spoo.me` API Keys**, **UPI VPA**, **Instagram / Google Business URLs**, and **Marquee Text**, then click **Save Settings** and **Test Connection**.
5. Tap **Copy Sync Link for Other Devices** in Settings to share a shortened onboarding URL with other phones or counter laptops before installing the PWA.

---

## 📄 License

MIT License — see [`LICENSE`](LICENSE).
