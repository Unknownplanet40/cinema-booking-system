# CineView Cinema Ticketing System

Full-stack Next.js (App Router, TypeScript) cinema ticketing platform with an interactive Three.js + CSS3D seat-view preview, multi-city/multi-branch showtimes, snack bar add-ons, promo coupons, scrypt session authentication, and SQLite + Drizzle ORM migrations.

## Features

- **Customer Storefront (`/`)**: Full-bleed hero showcase with trailer modal, category pills (`All Movies`, `Showing Today`, `Now Showing`, `Coming Soon / TBA`), and filters by city, cinema branch, genre, language, and title.
- **5-Step Booking & 3D Auditorium Preview (`/movies/[id]`)**:
  1. Choose cinema branch (`Metro Manila`, `Cebu`, `Davao`)
  2. Choose auditorium format (`Classic`, `IMAX`, `Infinity Vision`, `Director's Cut`, `Lounge Recliners`, `4DX`)
  3. Choose day & session time (12H format)
  4. Select seats on the 2D map or launch the interactive **View in 3D** auditorium:
     - **In-screen trailer**: `CSS3DRenderer` YouTube/video playback layered behind a WebGL cutout so front-row seat silhouettes naturally overlap the screen, with click-to-pause and sound controls.
     - **Realistic hall**: Contoured `InstancedMesh` chairs (`RoundedBoxGeometry`) matching the 2D center aisle, stepped risers with edge strips, pleated curtains, angled glowing format panels, wall sconces, speakers, `EXIT` signs, and twinkling ceiling stars.
     - **Camera & docked panel**: Drag-to-look, scroll/pinch zoom (`40°` to `85°`), `Reset view`, seat-switching chips, distance/FOV/offset telemetry, distance-calibrated seat sound slider, and `Confirm` / `Change seats` actions.
  5. Add snack bar items, apply promo coupons (`CINE20`, `WELCOME100`, `VIP15`), choose payment method, and receive a printable digital ticket stub.
  - **Release Guard**: Movies marked `TBA / Coming Soon` or with a future release date display release notices and block checkout in both UI and `POST /api/bookings`.
- **Real Auth & Role Portals**:
  - `/login` and `/register`: scrypt password hashing with HMAC-signed HTTP-only session cookies and automatic redirect away from auth pages when signed in.
  - `/my-tickets`: customer reservation history, digital stubs, and >2h cancellation refund policy.
  - `/staff`: Front Desk bookings lookup and guest check-in (`cashier`, `manager`, `admin`).
  - `/admin`: multi-branch analytics, **2-step TMDB import wizard** (metadata, release status, and optional multi-day scheduling), per-movie status controls, **Schedule Run** bulk scheduler (multi-hall, date range, 12H time chips, price updates), **Cinemas & Halls** manager (add cities, branches, and screen formats), and promo coupon management (`manager`, `admin`).
  - `/demo`: evaluator route with live database counts and one-click reset.

## Quickstart After Clone

```bash
npm install
npm run db:setup
npm run dev
```

Open `http://localhost:3000`.

### Seeded Accounts (Password: `Marquee123!`)
- Customer: `customer@cineview.local`
- Cashier: `cashier@cineview.local`
- Manager: `manager@cineview.local`
- Admin: `admin@cineview.local`

## Verification Commands

```bash
npm run typecheck
npx tsx --test src/lib/seatView.test.ts
npm run build
```

## Vercel Deployment Notes

- **Zero-config `/demo` mode**: When `VERCEL=1` and `DATABASE_URL` is unset, the app automatically initializes `/tmp/cineview-cinema.db`, runs `drizzle/` migrations, and seeds sample data on cold start.
- **Persistent remote database**: Set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` (LibSQL / Turso) and run `npm run db:setup`.
- **TMDB import (optional)**: Set `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN` in `.env.local` or Vercel environment variables to search and import live TMDB titles in `/admin`.
