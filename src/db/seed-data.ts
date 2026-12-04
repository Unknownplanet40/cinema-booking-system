import { count } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { hashPassword } from "@/lib/auth";
import * as schema from "./schema";
import {
  bookingSeats,
  bookingSnacks,
  bookings,
  cinemas,
  cities,
  coupons,
  halls,
  movies,
  sessions,
  showtimes,
  snacks,
  users,
} from "./schema";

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

export async function seedInitialData(
  db: LibSQLDatabase<typeof schema>,
  options: { reset?: boolean } = {}
) {
  if (options.reset) {
    await db.delete(sessions);
    await db.delete(bookingSnacks);
    await db.delete(bookingSeats);
    await db.delete(bookings);
    await db.delete(showtimes);
    await db.delete(halls);
    await db.delete(cinemas);
    await db.delete(cities);
    await db.delete(movies);
    await db.delete(snacks);
    await db.delete(coupons);
    await db.delete(users);
  } else {
    const [{ value: existingMovies }] = await db.select({ value: count() }).from(movies);
    if (existingMovies > 0) {
      return { seeded: false };
    }
  }

  const demoHash = hashPassword("Marquee123!");
  const insertedUsers = await db
    .insert(users)
    .values([
      {
        name: "Olivia Vance",
        email: "admin@cineview.local",
        passwordHash: demoHash,
        role: "admin",
      },
      {
        name: "Daniel Brooks",
        email: "manager@cineview.local",
        passwordHash: demoHash,
        role: "manager",
      },
      {
        name: "Samira Patel",
        email: "cashier@cineview.local",
        passwordHash: demoHash,
        role: "cashier",
      },
      {
        name: "Elena Navarro",
        email: "customer@cineview.local",
        passwordHash: demoHash,
        role: "customer",
      },
    ])
    .returning();

  const customerUser = insertedUsers[3];

  const insertedCities = await db
    .insert(cities)
    .values([{ name: "Metro Manila" }, { name: "Cebu" }, { name: "Davao" }])
    .returning();

  const [manila, cebu, davao] = insertedCities;

  const insertedCinemas = await db
    .insert(cinemas)
    .values([
      {
        cityId: manila.id,
        name: "CineView BGC Flagship",
        address: "High Street South, Bonifacio Global City",
      },
      {
        cityId: manila.id,
        name: "CineView Mall of Asia",
        address: "Seaside Blvd, Pasay City",
      },
      {
        cityId: cebu.id,
        name: "CineView Ayala Center Cebu",
        address: "Cebu Business Park, Cebu City",
      },
      {
        cityId: davao.id,
        name: "CineView Abreeza Davao",
        address: "J.P. Laurel Ave, Davao City",
      },
    ])
    .returning();

  const [bgc, moa, cebuCin, davaoCin] = insertedCinemas;

  const insertedHalls = await db
    .insert(halls)
    .values([
      {
        cinemaId: bgc.id,
        name: "Hall 1: Classic Velvet",
        screenType: "Classic",
        rowsCount: 7,
        colsCount: 10,
        vipRows: "F,G",
      },
      {
        cinemaId: bgc.id,
        name: "Hall 2: Infinity Vision",
        screenType: "Infinity Vision",
        rowsCount: 8,
        colsCount: 12,
        vipRows: "G,H",
      },
      {
        cinemaId: bgc.id,
        name: "Hall 3: Director's Lounge",
        screenType: "Lounge Recliners",
        rowsCount: 4,
        colsCount: 6,
        vipRows: "C,D",
      },
      {
        cinemaId: bgc.id,
        name: "Hall 4: 4DX Motion",
        screenType: "4DX",
        rowsCount: 6,
        colsCount: 10,
        vipRows: "E,F",
      },
      {
        cinemaId: moa.id,
        name: "MOA IMAX Laser",
        screenType: "IMAX",
        rowsCount: 8,
        colsCount: 12,
        vipRows: "G,H",
      },
      {
        cinemaId: cebuCin.id,
        name: "Cebu Director's Cut",
        screenType: "Director's Cut",
        rowsCount: 5,
        colsCount: 8,
        vipRows: "D,E",
      },
      {
        cinemaId: davaoCin.id,
        name: "Davao Classic Screen",
        screenType: "Classic",
        rowsCount: 6,
        colsCount: 10,
        vipRows: "F",
      },
    ])
    .returning();

  const [hClassic, hInfinity, hLounge, h4dx, hMoaImax, hCebuDir, hDavaoClassic] =
    insertedHalls;

  const insertedMovies = await db
    .insert(movies)
    .values([
      {
        title: "Avengers: Doomsday",
        slug: "avengers-doomsday",
        genre: "Action",
        language: "English",
        durationMin: 152,
        rating: "PG-13",
        director: "Joe Russo",
        synopsis:
          "Beloved heroes from three distinct universes are set on a deadly collision course and face an existential threat unlike anything they have ever encountered.",
        posterTone: "amber",
        posterUrl: "https://image.tmdb.org/t/p/w500/jzPwsojjFStf5lR5Nm07w2hH56G.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/rObL4of4eFA8yWaN9pRFo9aOVNi.jpg",
        trailerKey: "Wb8Tq_HD4E8",
        tmdbId: 1003596,
        status: "now_showing",
        releaseDate: "2026-12-16",
      },
      {
        title: "Dune: Part Two",
        slug: "dune-part-two",
        genre: "Sci-Fi",
        language: "English",
        durationMin: 167,
        rating: "PG-13",
        director: "Denis Villeneuve",
        synopsis:
          "Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a path of revenge against the conspirators who destroyed his family.",
        posterTone: "crimson",
        posterUrl: "https://image.tmdb.org/t/p/w500/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/eZ239CUp1d6OryZEBPnO2n87gMG.jpg",
        trailerKey: "U2Qp5pL3ovA",
        tmdbId: 693134,
        status: "now_showing",
        releaseDate: "2024-02-27",
      },
      {
        title: "Inside Out 2",
        slug: "inside-out-2",
        genre: "Animation",
        language: "English",
        durationMin: 97,
        rating: "PG",
        director: "Kelsey Mann",
        synopsis:
          "Teenager Riley's mind headquarters undergoes a sudden demolition to make room for new emotions when Anxiety shows up alongside Joy, Sadness, Anger, Fear, and Disgust.",
        posterTone: "teal",
        posterUrl: "https://image.tmdb.org/t/p/w500/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/p5ozvmdgsmbWe0H8Xk7Rc8SCwAB.jpg",
        trailerKey: "u69y5Ie519M",
        tmdbId: 1022789,
        status: "now_showing",
        releaseDate: "2024-06-11",
      },
      {
        title: "Oppenheimer",
        slug: "oppenheimer",
        genre: "Drama",
        language: "English",
        durationMin: 181,
        rating: "R",
        director: "Christopher Nolan",
        synopsis:
          "The story of J. Robert Oppenheimer's role in the development of the atomic bomb during World War II.",
        posterTone: "slate",
        posterUrl: "https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/neeNHeXjMF5fXoCJRsOmkNGC7q.jpg",
        trailerKey: "qiuSBWVdgLI",
        tmdbId: 872585,
        status: "now_showing",
        releaseDate: "2023-07-19",
      },
      {
        title: "Thunderbolts*",
        slug: "thunderbolts",
        genre: "Adventure",
        language: "English",
        durationMin: 127,
        rating: "PG-13",
        director: "Jake Schreier",
        synopsis:
          "After finding themselves ensnared in a death trap, seven disillusioned castoffs embark on a dangerous mission that forces them to confront the darkest corners of their pasts.",
        posterTone: "emerald",
        posterUrl: "https://image.tmdb.org/t/p/w500/hqcexYHbiTBfDIdDWxrxPtVndBX.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/rthMuZfFv4fqEU4JVbgSW9wQ8rs.jpg",
        trailerKey: "7rs_HhSA7XY",
        tmdbId: 986056,
        status: "now_showing",
        releaseDate: "2025-04-30",
      },
      {
        title: "Avatar: Fire and Ash",
        slug: "avatar-fire-and-ash",
        genre: "Sci-Fi",
        language: "English",
        durationMin: 198,
        rating: "PG-13",
        director: "James Cameron",
        synopsis:
          "Jake Sully and Neytiri face a new threat on Pandora when they encounter the Ash People, a violent Na'vi tribe led by the ruthless Varang.",
        posterTone: "indigo",
        posterUrl: "https://image.tmdb.org/t/p/w500/bRBeSHfGHwkEpImlhxPmOcUsaeg.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/u8DU5fkLoM5tTRukzPC31oGPxaQ.jpg",
        trailerKey: "Ma1x7ikpid8",
        tmdbId: 83533,
        status: "coming_soon",
        releaseDate: "2025-12-17",
      },
    ])
    .returning();

  const [m1, m2, m3, m4, m5] = insertedMovies;

  const insertedShowtimes = await db
    .insert(showtimes)
    .values([
      // Avengers: Doomsday across all 4 themed formats + cities
      {
        movieId: m1.id,
        hallId: hClassic.id,
        startsAt: formatLocalDayIso(0, 13, 0),
        basePriceCents: 36000,
        vipPriceCents: 46000,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: hInfinity.id,
        startsAt: formatLocalDayIso(0, 16, 30),
        basePriceCents: 52000,
        vipPriceCents: 65000,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: hLounge.id,
        startsAt: formatLocalDayIso(0, 19, 45),
        basePriceCents: 62000,
        vipPriceCents: 74000,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: h4dx.id,
        startsAt: formatLocalDayIso(0, 21, 0),
        basePriceCents: 59000,
        vipPriceCents: 69000,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: hMoaImax.id,
        startsAt: formatLocalDayIso(1, 14, 15),
        basePriceCents: 56000,
        vipPriceCents: 68000,
        status: "scheduled",
      },
      {
        movieId: m1.id,
        hallId: hCebuDir.id,
        startsAt: formatLocalDayIso(1, 18, 0),
        basePriceCents: 58000,
        vipPriceCents: 70000,
        status: "scheduled",
      },
      // Dune: Part Two
      {
        movieId: m2.id,
        hallId: hInfinity.id,
        startsAt: formatLocalDayIso(0, 12, 45),
        basePriceCents: 52000,
        vipPriceCents: 65000,
        status: "scheduled",
      },
      {
        movieId: m2.id,
        hallId: hLounge.id,
        startsAt: formatLocalDayIso(0, 16, 0),
        basePriceCents: 62000,
        vipPriceCents: 74000,
        status: "scheduled",
      },
      {
        movieId: m2.id,
        hallId: hMoaImax.id,
        startsAt: formatLocalDayIso(1, 19, 30),
        basePriceCents: 56000,
        vipPriceCents: 68000,
        status: "scheduled",
      },
      // Inside Out 2
      {
        movieId: m3.id,
        hallId: hClassic.id,
        startsAt: formatLocalDayIso(0, 10, 30),
        basePriceCents: 35000,
        vipPriceCents: 44000,
        status: "scheduled",
      },
      {
        movieId: m3.id,
        hallId: hDavaoClassic.id,
        startsAt: formatLocalDayIso(1, 13, 30),
        basePriceCents: 32000,
        vipPriceCents: 41000,
        status: "scheduled",
      },
      // Oppenheimer
      {
        movieId: m4.id,
        hallId: hCebuDir.id,
        startsAt: formatLocalDayIso(0, 15, 0),
        basePriceCents: 54000,
        vipPriceCents: 66000,
        status: "scheduled",
      },
      {
        movieId: m4.id,
        hallId: hClassic.id,
        startsAt: formatLocalDayIso(1, 19, 0),
        basePriceCents: 36000,
        vipPriceCents: 46000,
        status: "scheduled",
      },
      // Thunderbolts*
      {
        movieId: m5.id,
        hallId: h4dx.id,
        startsAt: formatLocalDayIso(0, 17, 15),
        basePriceCents: 58000,
        vipPriceCents: 68000,
        status: "scheduled",
      },
      {
        movieId: m5.id,
        hallId: hDavaoClassic.id,
        startsAt: formatLocalDayIso(2, 16, 30),
        basePriceCents: 34000,
        vipPriceCents: 43000,
        status: "scheduled",
      },
    ])
    .returning();

  const insertedSnacks = await db
    .insert(snacks)
    .values([
      {
        name: "Large Butter Popcorn",
        category: "Popcorn",
        description: "Freshly popped cinema kernels with warm cultured butter.",
        priceCents: 18500,
      },
      {
        name: "Caramel & Cheddar Duo",
        category: "Popcorn",
        description: "Half glazed caramel, half sharp cheddar.",
        priceCents: 22000,
      },
      {
        name: "Max Box Combo",
        category: "Combos",
        description: "Large popcorn plus two 22oz fountain sodas.",
        priceCents: 36000,
      },
      {
        name: "Iced Fountain Soda",
        category: "Drinks",
        description: "22oz chilled cola, lemon-lime, or iced tea.",
        priceCents: 9500,
      },
      {
        name: "Loaded Cinema Nachos",
        category: "Snacks",
        description: "Warm tortilla chips with aged cheese sauce and jalapenos.",
        priceCents: 21000,
      },
      {
        name: "Classic All-Beef Hotdog",
        category: "Snacks",
        description: "Grilled frankfurter in a toasted brioche bun.",
        priceCents: 14500,
      },
    ])
    .returning();

  await db.insert(coupons).values([
    {
      code: "CINE20",
      discountType: "percent",
      discountValue: 20,
      minSpendCents: 40000,
      active: true,
    },
    {
      code: "WELCOME100",
      discountType: "fixed",
      discountValue: 10000,
      minSpendCents: 45000,
      active: true,
    },
    {
      code: "VIP15",
      discountType: "percent",
      discountValue: 15,
      minSpendCents: 60000,
      active: true,
    },
  ]);

  const [popcorn, , combo] = insertedSnacks;

  const sampleBookings = [
    {
      bookingCode: "CV-48219A",
      showtime: insertedShowtimes[1],
      userId: customerUser.id,
      customerName: "Elena Navarro",
      customerEmail: "customer@cineview.local",
      issuedByRole: "customer" as const,
      paymentMethod: "card" as const,
      status: "confirmed" as const,
      seats: [
        { code: "E5", tier: "standard" as const, price: 52000 },
        { code: "E6", tier: "standard" as const, price: 52000 },
      ],
      snackItems: [{ snack: combo, qty: 1 }],
    },
    {
      bookingCode: "CV-73904B",
      showtime: insertedShowtimes[0],
      userId: null,
      customerName: "Marcus Bell",
      customerEmail: "marcus.bell@example.com",
      issuedByRole: "cashier" as const,
      paymentMethod: "cash" as const,
      status: "checked_in" as const,
      seats: [
        { code: "F4", tier: "vip" as const, price: 46000 },
        { code: "F5", tier: "vip" as const, price: 46000 },
      ],
      snackItems: [{ snack: popcorn, qty: 2 }],
    },
    {
      bookingCode: "CV-19542C",
      showtime: insertedShowtimes[2],
      userId: null,
      customerName: "Priya Nair",
      customerEmail: "priya.nair@example.com",
      issuedByRole: "customer" as const,
      paymentMethod: "ewallet" as const,
      status: "confirmed" as const,
      seats: [
        { code: "C3", tier: "vip" as const, price: 74000 },
        { code: "C4", tier: "vip" as const, price: 74000 },
      ],
      snackItems: [],
    },
  ];

  for (const spec of sampleBookings) {
    const ticketsTotalCents = spec.seats.reduce((s, x) => s + x.price, 0);
    const snacksTotalCents = spec.snackItems.reduce(
      (s, x) => s + x.snack.priceCents * x.qty,
      0
    );
    const totalCents = ticketsTotalCents + snacksTotalCents;

    const [created] = await db
      .insert(bookings)
      .values({
        bookingCode: spec.bookingCode,
        showtimeId: spec.showtime.id,
        userId: spec.userId,
        customerName: spec.customerName,
        customerEmail: spec.customerEmail,
        issuedByRole: spec.issuedByRole,
        seatsSummary: spec.seats.map((s) => s.code).join(", "),
        seatCount: spec.seats.length,
        ticketsTotalCents,
        snacksTotalCents,
        discountCents: 0,
        totalCents,
        paymentMethod: spec.paymentMethod,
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

    if (spec.snackItems.length > 0) {
      await db.insert(bookingSnacks).values(
        spec.snackItems.map((item) => ({
          bookingId: created.id,
          snackId: item.snack.id,
          snackName: item.snack.name,
          quantity: item.qty,
          unitPriceCents: item.snack.priceCents,
          totalCents: item.snack.priceCents * item.qty,
        }))
      );
    }
  }

  return { seeded: true };
}
