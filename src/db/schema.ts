import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const halls = sqliteTable("halls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  screenType: text("screen_type", { enum: ["Standard", "IMAX", "Dolby"] }).notNull(),
  rowsCount: integer("rows_count").notNull(),
  colsCount: integer("cols_count").notNull(),
  vipRows: text("vip_rows").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const movies = sqliteTable("movies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  genre: text("genre").notNull(),
  durationMin: integer("duration_min").notNull(),
  rating: text("rating", { enum: ["G", "PG", "PG-13", "R"] }).notNull(),
  director: text("director").notNull(),
  synopsis: text("synopsis").notNull(),
  posterTone: text("poster_tone", {
    enum: ["amber", "crimson", "teal", "slate", "emerald", "indigo"],
  })
    .notNull()
    .default("amber"),
  status: text("status", { enum: ["now_showing", "coming_soon", "archived"] })
    .notNull()
    .default("now_showing"),
  releaseDate: text("release_date").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const showtimes = sqliteTable("showtimes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  movieId: integer("movie_id")
    .notNull()
    .references(() => movies.id, { onDelete: "cascade" }),
  hallId: integer("hall_id")
    .notNull()
    .references(() => halls.id, { onDelete: "cascade" }),
  startsAt: text("starts_at").notNull(),
  basePriceCents: integer("base_price_cents").notNull(),
  vipPriceCents: integer("vip_price_cents").notNull(),
  status: text("status", { enum: ["scheduled", "cancelled", "completed"] })
    .notNull()
    .default("scheduled"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const bookings = sqliteTable("bookings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  bookingCode: text("booking_code").notNull().unique(),
  showtimeId: integer("showtime_id")
    .notNull()
    .references(() => showtimes.id, { onDelete: "cascade" }),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  issuedByRole: text("issued_by_role", { enum: ["cashier", "manager", "admin"] })
    .notNull()
    .default("cashier"),
  seatsSummary: text("seats_summary").notNull(),
  seatCount: integer("seat_count").notNull(),
  totalCents: integer("total_cents").notNull(),
  status: text("status", { enum: ["confirmed", "checked_in", "cancelled"] })
    .notNull()
    .default("confirmed"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const bookingSeats = sqliteTable(
  "booking_seats",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    showtimeId: integer("showtime_id")
      .notNull()
      .references(() => showtimes.id, { onDelete: "cascade" }),
    seatCode: text("seat_code").notNull(),
    seatTier: text("seat_tier", { enum: ["standard", "vip"] }).notNull(),
    priceCents: integer("price_cents").notNull(),
  },
  (table) => [
    uniqueIndex("booking_seats_showtime_seat_uidx").on(
      table.showtimeId,
      table.seatCode
    ),
  ]
);

export type Hall = typeof halls.$inferSelect;
export type Movie = typeof movies.$inferSelect;
export type Showtime = typeof showtimes.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type BookingSeat = typeof bookingSeats.$inferSelect;
