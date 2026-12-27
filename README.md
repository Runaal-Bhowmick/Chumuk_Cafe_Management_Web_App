# Chumuk Cafe — POS, Billing & Google Sheets PWA

An installable Progressive Web App (PWA) for **Chumuk Cafe** built with **Next.js 16**, **TypeScript**, and **Tailwind CSS**, designed for fast counter ordering, live bill editing, WhatsApp GST invoicing, multi-device Google Sheets synchronization, and static hosting on **GitHub Pages**.

---

## Features

### 1. Permanent Header, Global Navigation & Home Screen (`/`)
* **Permanent Header:** Visible across every page with a left **Hamburger Menu**, centered **Chumuk Cafe Logo** (logo-only by default, with a Settings option to show text beside the logo), and a right **Home** button.
* **Hamburger Drawer:** Links to **Orders & Billing**, **Analytics**, **Menu Manager**, **Favourites**, **Order History**, **Settings**, and **Help**.
* **Running Sales Total:** Displays today's real-time completed revenue (`₹`), today's order count, next continuous Order ID, and active pending queue count.
* **Global Search Bar & Quick Actions:** Search bar at the top activates item recommendations/search inline on Home, paired with **New Order**, **Orders & Billing**, and **Add Items** action cards.

### 2. Menu Manager (`/menu`)
* Add, edit, and delete dishes with **Name**, **Description**, and **Price (`₹`)**.
* **Available / Sold Out Toggle:** Instantly hide/disable dishes without deleting them from the menu.
* **Mark Frequent Orders:** Tag daily staples (e.g., Chai, Cigarettes, Fries) so they appear automatically when starting an order.

### 3. Interactive Ordering & Search (`/new-order` & Home Search)
* **Frequent Recommendations:** Displays frequent items automatically before typing.
* **Live Search:** Typing clears recommendations and shows matching items; **Sold Out** items appear greyed out with disabled `+` / `-` buttons so they cannot be added.
* **Immediate `+` / `-` Controls:** Adjust cart quantities directly on each item card.
* **Continuous Sequential Order ID:** Zero-padded 6-digit Order ID (`000001`, `000002`, ...) that continues across days and months without resetting.
* **Customer Identification & Favourites Dropdown:** Select a saved regular customer from the **Favourite Customer** dropdown to pre-fill **Customer Name** and **WhatsApp Number**, or type details manually for new customers.
* **Payment Method Checkboxes:** Three mutually exclusive checkboxes for **UPI**, **Cash**, and **Both**.

### 4. Favourites (`/favourites`)
* Manage regular customers (**Name** and **WhatsApp Number**) with search, duplicate-number checks, edit, and delete.
* Syncs across all connected devices via Google Sheets (`FavouriteCustomers`).

### 5. Active Orders, Live Modification & WhatsApp Billing (`/orders`)
* **Pending Payment & Completed Payment Tabs:** Searchable by **Customer Name**, **WhatsApp Number**, or **Order `#`**.
* **Tap-to-Expand Live Editing:** Expand any pending order card to adjust quantities (`+` / `-`), delete items, add new available items on the spot, or switch payment method with live subtotal and GST recalculation.
* **Digital GST Invoice & WhatsApp Billing:** Tap **Complete Payment** to review the itemized invoice (Subtotal, configurable GST %, Grand Total), open a pre-filled WhatsApp bill message (`https://wa.me/...`) to review and send manually, and tap **Mark as Paid** to move the order to **Completed Payment**.

### 6. Order History (`/history`)
* Displays completed bills for the current month fetched from **Workbook 1** (`SalesLedger` + local cache), with invoice replay and sync retry controls. Clears automatically when the month closes and archives into Workbook 2.

### 7. Cross-Device Sync, Resets & 2-Workbook Analytics (`/analytics`, `/settings`)
* **Same-Browser Sync:** Open tabs sync instantaneously via `BroadcastChannel` and `localStorage` events.
* **Multi-Device Sync (Google Sheets):** Uses `docs/google-apps-script.gs` deployed on **Workbook 1** to sync `MenuItems`, `FavouriteCustomers`, `LiveOrders`, and `AppConfig` across phones, tablets, and laptops (~4-second background polling + immediate local writes with offline retry).
* **12:00 AM Daily Reset:** Every night at midnight, `LiveOrders` and the **Orders & Billing** page reset to `0` for the new day (unpaid pending orders are backed up to `MidnightArchive`, while paid orders remain saved in `SalesLedger`).
* **Month-End Auto-Archive (2-Workbook Setup):**
  * **Workbook 1** holds live sync and current month `SalesLedger` → powers **Order History** and **Daily / Weekly** Analytics.
  * At month-end, finished months automatically copy into monthly tabs (e.g., `Dec 2026`, `Jan 2027`) in **Workbook 2** and wipe from Workbook 1 (keeping continuous Order IDs intact) → powers **Monthly / Yearly** Analytics.

---

## Tech Stack

* **Framework:** Next.js `16.5.3` (App Router, `output: "export"` static export)
* **Language & UI:** React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`
* **PWA:** Web App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`), custom PNG icons (`public/icons/`)
* **Backend / Cloud Ledger:** Google Apps Script (`docs/google-apps-script.gs`) + Google Sheets (2 Workbooks)
* **Hosting:** GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`)

---

## Project Structure

```text
├── .github/workflows/deploy.yml   # GitHub Pages static build & deploy workflow
├── docs/google-apps-script.gs     # Google Apps Script (Code.gs) for 2-Workbook sync & archive
├── local assets/Logo.jpg          # Source brand logo
├── public/
│   ├── .nojekyll                  # Ensures GitHub Pages serves _next/ static assets
│   ├── icons/                     # 192x192, 512x512, and apple-touch-icon PNGs
│   ├── logo.jpg                   # Served logo asset
│   └── sw.js                      # Offline app-shell Service Worker
├── src/
│   ├── app/
│   │   ├── analytics/page.tsx     # Daily/Weekly (WB1) & Monthly/Yearly (WB2) revenue views
│   │   ├── favourites/page.tsx    # Regular customers manager
│   │   ├── help/page.tsx          # Workflow, Code.gs, and PWA install guide
│   │   ├── history/page.tsx       # Current month completed orders (WB1)
│   │   ├── menu/page.tsx          # Menu manager (Available/Sold Out, Frequent items)
│   │   ├── new-order/page.tsx     # Dedicated ordering flow
│   │   ├── orders/page.tsx        # Unified Orders & Billing (Pending & Completed tabs)
│   │   ├── settings/page.tsx      # Branding, GST %, 2-Workbook URLs, Sync Link, JSON backup
│   │   ├── globals.css            # Custom theme CSS variables & utilities
│   │   ├── layout.tsx             # Root layout, fonts & PWA metadata
│   │   ├── manifest.ts            # Dynamic basePath-aware Web App Manifest
│   │   └── page.tsx               # Home dashboard
│   ├── components/
│   │   ├── AppShell.tsx           # Permanent header, logo & Hamburger navigation drawer
│   │   ├── InvoiceModal.tsx       # Digital GST invoice & WhatsApp trigger modal
│   │   ├── OrderBuilder.tsx       # Search, Frequent recommendations, Favourites dropdown & cart
│   │   └── PaymentMethodCheckboxes.tsx
│   └── lib/
│       ├── appsScriptTemplate.ts  # Generated Code.gs string for one-click copy in UI
│       ├── basePath.ts            # Subpath helper for GitHub Pages vs local root
│       ├── format.ts              # Currency, GST, continuous Order ID, date & WhatsApp helpers
│       ├── sheets.ts              # Google Apps Script REST client
│       ├── store.tsx              # Persistent client store, 12 AM/month-end rollover & sync loop
│       └── types.ts               # Shared TypeScript interfaces
├── next.config.ts                 # Static export configuration
└── package.json
```

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

To run checks and create a static production build (`./out`):

```bash
npx tsc --noEmit
npm run lint
npm run build
```

---

## Google Sheets Setup (2 Workbooks)

1. Create two Google Sheets in the **same Google account**:
   * **Workbook 1:** Live Sync & Current Month Sales
   * **Workbook 2:** Monthly Archive (for Monthly & Yearly Analytics)
2. Open **Workbook 1 → Extensions → Apps Script**, paste the contents of [`docs/google-apps-script.gs`](docs/google-apps-script.gs) into `Code.gs` (or copy it directly from the app's **Settings / Help** page), and click **Save**.
3. Click **Deploy → New deployment** (or **Manage deployments → Edit → New version** when updating), choose **Web app**, set:
   * **Execute as:** `Me`
   * **Who has access:** `Anyone`
   * Authorize Google's permissions prompt so Workbook 1 can access Workbook 2.
4. Open the web app → **Settings**:
   * Paste Workbook 1's `/exec` URL into **Workbook 1 — Google Apps Script Web App URL**.
   * Paste Workbook 2's Google Sheet URL (or Sheet ID) into **Workbook 2 — Archive Google Sheet URL or ID**.
   * Click **Save Settings** and **Test Connection**.
5. **Connect Other Devices:** Click **Copy Sync Link for Other Devices** in **Settings** and open that link on your phones/tablets before installing as a PWA.

---

## Deploying to GitHub Pages

1. Push the repository to the `main` branch on GitHub.
2. In your GitHub repository, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) automatically builds `./out` with the repository `basePath` and publishes your PWA over HTTPS at:
   `https://<your-username>.github.io/Chumuk_Cafe_Management_Web_App/`

---

## License

MIT License — see [`LICENSE`](LICENSE).
