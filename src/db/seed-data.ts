import { count } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { bookingSeats, bookings, halls, movies, showtimes } from "./schema";

function formatLocalDayIso(dayOffset: number, hour: number, minute: number): string {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:00`;
}

function formatDateOnly(dayOffset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function seedInitialData(
  db: LibSQLDatabase<typeof schema>,
  options: { reset?: boolean } = {}
) {
  if (options.reset) {
    await db.delete(bookingSeats);
    await db.delete(bookings);
    await db.delete(showtimes);
    await db.delete(movies);
    await db.delete(halls);
  } else {
    const [{ value: existingMovies }] = await db.select({ value: count() }).from(movies);
    if (existingMovies > 0) {
      return { seeded: false };
    }
  }

  const insertedHalls = await db
    .insert(halls)
    .values([
      {
        name: "Hall 1: Main Screen",
        screenType: "IMAX",
        rowsCount: 7,
        colsCount: 10,
        vipRows: "F,G",
      },
      {
        name: "Hall 2: Studio Screen",
        screenType: "Dolby",
        rowsCount: 6,
        colsCount: 8,
        vipRows: "E,F",
      },
      {
        name: "Hall 3: Balcony Screen",
        screenType: "Standard",
        rowsCount: 5,
        colsCount: 8,
        vipRows: "E",
      },
    ])
    .returning();

  const insertedMovies = await db
    .insert(movies)
    .values([
      {
        title: "Midnight Signal",
        slug: "midnight-signal",
        genre: "Thriller",
        durationMin: 128,
        rating: "PG-13",
        director: "Nadia Alverez",
        synopsis:
          "A coastal radio technician intercepts a forgotten maritime frequency and traces its origin across three harbor towns before dawn.",
        posterTone: "amber",
        status: "now_showing",
        releaseDate: formatDateOnly(-14),
      },
      {
        title: "The Amber Projectionist",
        slug: "the-amber-projectionist",
        genre: "Drama",
        durationMin: 114,
        rating: "PG",
        director: "Julian Mercer",
        synopsis:
          "Inside a single-screen neighborhood theater facing demolition, a retired archivist restores an uncredited reel found in the booth.",
        posterTone: "crimson",
        status: "now_showing",
        releaseDate: formatDateOnly(-9),
      },
      {
        title: "Harbor of Glass",
        slug: "harbor-of-glass",
        genre: "Mystery",
        durationMin: 136,
        rating: "R",
        director: "Sora Takahashi",
        synopsis:
          "An insurance investigator audits a sunken freighter manifest and uncovers two rival crews claiming the same cargo.",
        posterTone: "teal",
        status: "now_showing",
        releaseDate: formatDateOnly(-5),
      },
      {
        title: "Solstice Express",
        slug: "solstice-express",
        genre: "Adventure",
        durationMin: 118,
        rating: "PG",
        director: "Mateo Silva",
        synopsis:
          "An overnight mountain railway carries five strangers through an unexpected winter storm toward a remote observatory.",
        posterTone: "emerald",
        status: "now_showing",
        releaseDate: formatDateOnly(-2),
      },
      {
        title: "Paper Orbit",
        slug: "paper-orbit",
        genre: "Sci-Fi",
        durationMin: 122,
        rating: "PG-13",
        director: "Claire Lindqvist",
        synopsis:
          "Engineers at a quiet desert tracking station race to decode telemetry from a probe thought lost thirty years earlier.",
        posterTone: "indigo",
        status: "now_showing",
        releaseDate: formatDateOnly(-21),
      },
      {
        title: "Last Train to Kyoto",
        slug: "last-train-to-kyoto",
        genre: "Drama",
        durationMin: 109,
        rating: "PG",
        director: "Kenji Watanabe",
        synopsis:
          "Two estranged siblings reunite during a rainy autumn evening to return an heirloom camera before midnight.",
        posterTone: "slate",
        status: "coming_soon",
        releaseDate: formatDateOnly(10),
      },
    ])
    .returning();

  const [hall1, hall2, hall3] = insertedHalls;
  const [m1, m2, m3, m4, m5] = insertedMovies;

  const insertedShowtimes = await db
    .insert(showtimes)
    .values([
      {
        movieId: m1.id,
        hallId: hall1.id,
        startsAt: formatLocalDayIso(0, 14, 0),
        basePriceCents: 1400,
        vipPriceCents: 2000,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: hall1.id,
        startsAt: formatLocalDayIso(0, 19, 30),
        basePriceCents: 1600,
        vipPriceCents: 2200,
        status: "scheduled",
      },
      {
        movieId: m2.id,
        hallId: hall2.id,
        startsAt: formatLocalDayIso(0, 15, 15),
        basePriceCents: 1300,
        vipPriceCents: 1800,
        status: "scheduled",
      },
      {
        movieId: m2.id,
        hallId: hall3.id,
        startsAt: formatLocalDayIso(0, 20, 0),
        basePriceCents: 1200,
        vipPriceCents: 1650,
        status: "scheduled",
      },
      {
        movieId: m3.id,
        hallId: hall2.id,
        startsAt: formatLocalDayIso(0, 18, 15),
        basePriceCents: 1450,
        vipPriceCents: 1950,
        status: "scheduled",
      },
      {
        movieId: m4.id,
        hallId: hall3.id,
        startsAt: formatLocalDayIso(0, 16, 30),
        basePriceCents: 1200,
        vipPriceCents: 1600,
        status: "scheduled",
      },
      {
        movieId: m5.id,
        hallId: hall1.id,
        startsAt: formatLocalDayIso(0, 22, 15),
        basePriceCents: 1500,
        vipPriceCents: 2100,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: hall1.id,
        startsAt: formatLocalDayIso(1, 13, 30),
        basePriceCents: 1400,
        vipPriceCents: 2000,
        status: "scheduled",
      },
      {
        movieId: m3.id,
        hallId: hall1.id,
        startsAt: formatLocalDayIso(1, 17, 0),
        basePriceCents: 1600,
        vipPriceCents: 2200,
        status: "scheduled",
      },
      {
        movieId: m4.id,
        hallId: hall2.id,
        startsAt: formatLocalDayIso(1, 14, 45),
        basePriceCents: 1350,
        vipPriceCents: 1850,
        status: "scheduled",
      },
      {
        movieId: m2.id,
        hallId: hall3.id,
        startsAt: formatLocalDayIso(2, 16, 0),
        basePriceCents: 1200,
        vipPriceCents: 1650,
        status: "scheduled",
      },
      {
        movieId: m5.id,
        hallId: hall2.id,
        startsAt: formatLocalDayIso(2, 19, 45),
        basePriceCents: 1450,
        vipPriceCents: 1950,
        status: "scheduled",
      },
    ])
    .returning();

  const initialBookingsSpec = [
    {
      bookingCode: "MD-48219A",
      showtime: insertedShowtimes[0],
      customerName: "Elena Navarro",
      customerEmail: "elena.navarro@example.com",
      issuedByRole: "cashier" as const,
      status: "checked_in" as const,
      seats: [
        { code: "D5", tier: "standard" as const, price: 1400 },
        { code: "D6", tier: "standard" as const, price: 1400 },
      ],
    },
    {
      bookingCode: "MD-73904B",
      showtime: insertedShowtimes[1],
      customerName: "Marcus Bell",
      customerEmail: "marcus.bell@example.com",
      issuedByRole: "cashier" as const,
      status: "confirmed" as const,
      seats: [
        { code: "F4", tier: "vip" as const, price: 2200 },
        { code: "F5", tier: "vip" as const, price: 2200 },
        { code: "F6", tier: "vip" as const, price: 2200 },
      ],
    },
    {
      bookingCode: "MD-19542C",
      showtime: insertedShowtimes[2],
      customerName: "Priya Nair",
      customerEmail: "priya.nair@example.com",
      issuedByRole: "manager" as const,
      status: "confirmed" as const,
      seats: [
        { code: "C3", tier: "standard" as const, price: 1300 },
        { code: "C4", tier: "standard" as const, price: 1300 },
      ],
    },
    {
      bookingCode: "MD-60488D",
      showtime: insertedShowtimes[4],
      customerName: "Tomasz Kowalski",
      customerEmail: "tomasz.k@example.com",
      issuedByRole: "cashier" as const,
      status: "checked_in" as const,
      seats: [
        { code: "E4", tier: "vip" as const, price: 1950 },
        { code: "E5", tier: "vip" as const, price: 1950 },
      ],
    },
    {
      bookingCode: "MD-82710E",
      showtime: insertedShowtimes[5],
      customerName: "Hana Sato",
      customerEmail: "hana.sato@example.com",
      issuedByRole: "admin" as const,
      status: "confirmed" as const,
      seats: [
        { code: "B4", tier: "standard" as const, price: 1200 },
        { code: "B5", tier: "standard" as const, price: 1200 },
      ],
    },
    {
      bookingCode: "MD-31956F",
      showtime: insertedShowtimes[1],
      customerName: "David Okafor",
      customerEmail: "david.okafor@example.com",
      issuedByRole: "cashier" as const,
      status: "confirmed" as const,
      seats: [
        { code: "C7", tier: "standard" as const, price: 1600 },
        { code: "C8", tier: "standard" as const, price: 1600 },
      ],
    },
  ];

  for (const spec of initialBookingsSpec) {
    const totalCents = spec.seats.reduce((sum, s) => sum + s.price, 0);
    const seatsSummary = spec.seats.map((s) => s.code).join(", ");
    const [created] = await db
      .insert(bookings)
      .values({
        bookingCode: spec.bookingCode,
        showtimeId: spec.showtime.id,
        customerName: spec.customerName,
        customerEmail: spec.customerEmail,
        issuedByRole: spec.issuedByRole,
        seatsSummary,
        seatCount: spec.seats.length,
        totalCents,
        status: spec.status,
      })
      .returning();

    await db.insert(bookingSeats).values(
      spec.seats.map((s) => ({
        bookingId: created.id,
        showtimeId: spec.showtime.id,
        seatCode: s.code,
        seatTier: s.tier,
        priceCents: s.price,
      }))
    );
  }

  return { seeded: true };
}
