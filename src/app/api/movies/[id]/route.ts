import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { movies } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const updateMovieSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  genre: z.string().trim().min(1).max(60).optional(),
  durationMin: z.coerce.number().int().min(30).max(360).optional(),
  rating: z.enum(["G", "PG", "PG-13", "R"]).optional(),
  director: z.string().trim().min(1).max(100).optional(),
  synopsis: z.string().trim().min(10).max(600).optional(),
  posterTone: z
    .enum(["amber", "crimson", "teal", "slate", "emerald", "indigo"])
    .optional(),
  status: z.enum(["now_showing", "coming_soon", "archived"]).optional(),
  releaseDate: z.string().trim().min(4).max(32).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!hasPermission(role, "movies:write")) {
      return NextResponse.json(
        { error: "Manager or Admin role required to update movies." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const movieId = Number(id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return NextResponse.json({ error: "Invalid movie ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateMovieSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid movie update." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [updated] = await db
      .update(movies)
      .set(parsed.data)
      .where(eq(movies.id, movieId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    }

    return NextResponse.json({ movie: updated });
  } catch (err) {
    console.error("PATCH /api/movies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update movie." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!hasPermission(role, "movies:write")) {
      return NextResponse.json(
        { error: "Manager or Admin role required to delete movies." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const movieId = Number(id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return NextResponse.json({ error: "Invalid movie ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [deleted] = await db
      .delete(movies)
      .where(eq(movies.id, movieId))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    }

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/movies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete movie." }, { status: 500 });
  }
}
