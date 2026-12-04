# MarqueeDesk: Cinema Ticketing Management System

Full-stack Next.js (App Router, TypeScript) cinema ticketing and box-office operations dashboard backed by SQLite and Drizzle ORM, with SQL migrations and automatic seed support for both local development and Vercel demo deployments.

## Features

- **Box Office (`/`)**: Browse active films, filter by genre, screening date, or search query, and launch directly into seat selection.
- **Interactive Seat Map (`/book/[showtimeId]`)**: Standard and VIP row pricing, keyboard-accessible seat grid, SQLite unique-constraint protection against double-booking, and printable digital ticket stubs with booking codes.
- **Bookings & Check-In Desk (`/bookings`)**: Search reservations by booking code or guest name, check guests in, inspect ticket stubs, or cancel bookings to release seats immediately.
- **Showtimes, Movies & Halls (`/schedule`, `/movies`, `/halls`)**: Manager and Admin operations with automatic 15-minute hall overlap validation and live auditorium grid previews.
- **Admin Overview (`/admin`)**: Real-time SQLite revenue, occupancy by hall, role access matrix, and database reset controls.
- **Interactive Demo (`/demo`)**: Evaluator route with live SQLite row counts, instant role switching (`Cashier`, `Manager`, `Admin`), and one-click database reset.

## Quickstart After Clone

```bash
npm install
npm run db:setup
npm run dev
```

Open `http://localhost:3000` in your browser.

`npm run db:setup` applies the SQL migrations in `drizzle/` to `data/cinema.db` and seeds initial halls, movies, showtimes, and sample bookings.

## Available Scripts

- `npm run dev`: Start the Next.js development server.
- `npm run build`: Build the production bundle.
- `npm run start`: Run the production server.
- `npm run typecheck`: Run TypeScript type checking.
- `npm run db:generate`: Generate a new Drizzle SQL migration from `src/db/schema.ts`.
- `npm run db:migrate`: Apply pending SQL migrations in `drizzle/`.
- `npm run db:seed`: Seed initial records if the database is empty.
- `npm run db:setup`: Run migrations and seed the database.
- `npm run db:reset`: Clear and re-seed the database.

## Vercel Deployment Notes

- **Zero-config `/demo` mode**: When `VERCEL=1` and `DATABASE_URL` is unset, the app automatically initializes `/tmp/cinema-booking.db`, runs the SQL migrations in `drizzle/`, and seeds initial data on cold start. Note that `/tmp` storage on serverless functions is ephemeral across cold starts.
- **Persistent remote database**: Set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` (for LibSQL / Turso) in your environment variables, then run `npm run db:setup` to persist bookings across deployments. See `.env.example` for reference.
