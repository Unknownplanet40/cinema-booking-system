import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["customer", "cashier", "manager", "admin"] })
    .notNull()
    .default("customer"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const cities = sqliteTable("cities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const cinemas = sqliteTable("cinemas", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  cityId: integer("city_id")
    .notNull()
    .references(() => cities.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  address: text("address").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const halls = sqliteTable("halls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  cinemaId: integer("cinema_id")
    .notNull()
    .references(() => cinemas.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  screenType: text("screen_type", {
    enum: [
      "Classic",
      "IMAX",
      "Infinity Vision",
      "Director's Cut",
      "Lounge Recliners",
      "4DX",
    ],
  }).notNull(),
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
  language: text("language").notNull().default("English"),
  durationMin: integer("duration_min").notNull(),
  rating: text("rating", { enum: ["G", "PG", "PG-13", "R"] }).notNull(),
  director: text("director").notNull(),
  synopsis: text("synopsis").notNull(),
  posterTone: text("poster_tone", {
    enum: ["amber", "crimson", "teal", "slate", "emerald", "indigo"],
  })
    .notNull()
    .default("amber"),
  posterUrl: text("poster_url"),
  backdropUrl: text("backdrop_url"),
  trailerKey: text("trailer_key"),
  tmdbId: integer("tmdb_id"),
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

export const snacks = sqliteTable("snacks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  category: text("category", { enum: ["Popcorn", "Combos", "Drinks", "Snacks"] }).notNull(),
  description: text("description").notNull(),
  priceCents: integer("price_cents").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const coupons = sqliteTable("coupons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  discountType: text("discount_type", { enum: ["percent", "fixed"] }).notNull(),
  discountValue: integer("discount_value").notNull(),
  minSpendCents: integer("min_spend_cents").notNull().default(0),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  expiresAt: text("expires_at"),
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
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  issuedByRole: text("issued_by_role", {
    enum: ["customer", "cashier", "manager", "admin"],
  })
    .notNull()
    .default("customer"),
  seatsSummary: text("seats_summary").notNull(),
  seatCount: integer("seat_count").notNull(),
  ticketsTotalCents: integer("tickets_total_cents").notNull(),
  snacksTotalCents: integer("snacks_total_cents").notNull().default(0),
  discountCents: integer("discount_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  couponCode: text("coupon_code"),
  paymentMethod: text("payment_method", { enum: ["card", "cash", "ewallet"] })
    .notNull()
    .default("card"),
  status: text("status", { enum: ["confirmed", "checked_in", "cancelled"] })
    .notNull()
    .default("confirmed"),
  refundedCents: integer("refunded_cents").notNull().default(0),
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

export const bookingSnacks = sqliteTable("booking_snacks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  bookingId: integer("booking_id")
    .notNull()
    .references(() => bookings.id, { onDelete: "cascade" }),
  snackId: integer("snack_id")
    .notNull()
    .references(() => snacks.id, { onDelete: "cascade" }),
  snackName: text("snack_name").notNull(),
  quantity: integer("quantity").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
});

export type User = typeof users.$inferSelect;
export type City = typeof cities.$inferSelect;
export type Cinema = typeof cinemas.$inferSelect;
export type Hall = typeof halls.$inferSelect;
export type Movie = typeof movies.$inferSelect;
export type Showtime = typeof showtimes.$inferSelect;
export type Snack = typeof snacks.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
