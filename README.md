# Morrow Café ordering prototype

A mobile-first café QR ordering site with six table routes, persistent SQLite-compatible storage, and a vendor dashboard that refreshes automatically. The menu artwork is local SVG/CSS, so the menu does not depend on an image service.

## Run locally

Requirements: Node.js 24 and npm.

```powershell
npm.cmd install
npm.cmd start
```

Open:

- Customer menus: `http://localhost:3000/table/1` through `/table/6`
- Vendor dashboard: `http://localhost:3000/vendor`
- Table QR codes: `http://localhost:3000/qr`

Without Turso credentials, local mode stores data in `data/morrow-cafe.db`. Orders use server-side menu prices and stay in that local database across restarts.

## Deploy from Git to Vercel

Vercel Functions run on separate instances with an ephemeral filesystem, so the local database file is only for local development. Production uses Turso Cloud, a hosted SQLite-compatible database. Vercel’s Turso integration provides the `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` variables.

Without a Turso URL, the deployed site runs in browser demo mode. Orders and vendor updates are stored in the current browser and shared across its tabs. Connect Turso to share orders across devices and retain them centrally.

1. Push this project to a Git repository.
2. In Vercel, choose **Add New → Project** and import that repository. Keep the project root at this folder. Vercel can serve the `public` directory and build the root `api` functions without a frontend build command.
3. Add the **Turso Cloud** integration from the Vercel Marketplace and connect a database to this project. Make sure the integration variables are available to both Preview and Production deployments.
4. Optionally set `SITE_URL` to the public base address, such as `https://your-project.vercel.app`. If it is unset, QR links use the host that served the QR page.
5. Deploy. The app creates its tables and seeds six tables and the sample menu on first request.

After deployment, check `/table/1` through `/table/6`, `/vendor`, `/qr`, and `/api/menu`. Each Git deployment uses the connected hosted database; Preview and Production can use separate Turso databases by assigning their integration variables per environment.

## Verify locally

With the local server running in one terminal, run this in another:

```powershell
npm.cmd run verify
```

The verification script checks all six table routes and QR payloads, menu/search code, order submission and server totals, automatic dashboard polling, acknowledgement, payment marking, and SQLite-compatible persistence.

## Phone access on the same Wi-Fi

1. Find the computer’s Wi-Fi IPv4 address with `ipconfig` on Windows.
2. Set it before starting the local server:

   ```powershell
   $env:SITE_URL = "http://192.168.1.25:3000"
   npm.cmd start
   ```

   Replace `192.168.1.25` with the computer’s actual address. If Windows asks, allow Node.js on the private network.
3. On the phone, open that address followed by `/table/1`. Open `/qr` from the same LAN address to download or print the six codes.

## Implementation notes

- The customer cart is local to the table route. Order totals are calculated from stored menu prices on the server.
- The vendor dashboard checks for orders every 3.5 seconds. That works across Vercel function instances without keeping a server process or event stream open.
- Payment is recorded in person. No customer accounts, online payments, kitchen workflow, or delivery workflow are included.
- Each full QR target URL, including `/table/n`, supports up to 78 UTF-8 bytes; keep `SITE_URL` under 70 characters.
