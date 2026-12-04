# CineView Cinema Ticketing System

Full-stack Next.js (App Router, TypeScript) cinema ticketing platform with Three.js 3D seat-view previews, multi-city/multi-branch showtimes, snack bar add-ons, promo coupons, scrypt session authentication, and SQLite + Drizzle ORM migrations.

## Features

- **Customer Storefront (`/`)**: Full-bleed hero showcase with trailer modal, category pills (`All Movies`, `Showing Today`, `Now Showing`, `Coming Soon / TBA`), and filters by city, cinema branch, genre, language, and title.
- **5-Step Booking & 3D Auditorium Preview (`/movies/[id]`)**:
  1. Choose cinema branch (`Metro Manila`, `Cebu`, `Davao`)
  2. Choose auditorium format (`Classic`, `IMAX`, `Infinity Vision`, `Director's Cut`, `Lounge Recliners`, `4DX`)
  3. Choose day & session time
  4. Select seats on the 2D map or launch the interactive Three.js **View in 3D** auditorium (camera fly-in to eye-level, drag-to-look-around, live distance/FOV/seat-score telemetry, and trailer overlay)
  5. Add snack bar items, apply promo coupons (`CINE20`, `WELCOME100`, `VIP15`), choose payment method, and receive a printable digital ticket stub.
- **Real Auth & Role Portals**:
  - `/login` and `/register`: scrypt password hashing with HMAC-signed HTTP-only session cookies.
  - `/my-tickets`: customer reservation history, digital stubs, and >2h cancellation refund policy.
  - `/staff`: Front Desk bookings lookup and guest check-in (`cashier`, `manager`, `admin`).
  - `/admin`: multi-branch analytics, TMDB movie import, showtime scheduling with 15-min overlap guard, and promo coupon management (`manager`, `admin`).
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

## Vercel Deployment Notes

- **Zero-config `/demo` mode**: When `VERCEL=1` and `DATABASE_URL` is unset, the app automatically initializes `/tmp/cineview-cinema.db`, runs `drizzle/` migrations, and seeds sample data on cold start.
- **Persistent remote database**: Set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` (LibSQL / Turso) and run `npm run db:setup`.
- **TMDB import (optional)**: Set `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN` in `.env.local` or Vercel environment variables to search and import live TMDB titles in `/admin`.
