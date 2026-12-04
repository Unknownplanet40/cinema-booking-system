"use client";

import { useCallback, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { type PosterTone } from "@/components/MoviePosterCard";
import { useRole } from "@/components/RoleProvider";
import { RefreshIcon } from "@/components/icons";

type MovieRow = {
  id: number;
  title: string;
  genre: string;
  durationMin: number;
  rating: "G" | "PG" | "PG-13" | "R";
  director: string;
  synopsis: string;
  posterTone: PosterTone;
  status: "now_showing" | "coming_soon" | "archived";
  releaseDate: string;
};

type MovieFormState = {
  title: string;
  genre: string;
  durationMin: string;
  rating: "G" | "PG" | "PG-13" | "R";
  director: string;
  synopsis: string;
  posterTone: PosterTone;
  status: "now_showing" | "coming_soon" | "archived";
  releaseDate: string;
};

const EMPTY_FORM: MovieFormState = {
  title: "",
  genre: "Drama",
  durationMin: "115",
  rating: "PG-13",
  director: "",
  synopsis: "",
  posterTone: "amber",
  status: "now_showing",
  releaseDate: new Date().toISOString().slice(0, 10),
};

export default function MoviesCatalogPage() {
  const { role, setRole, roleFetch } = useRole();
  const canManage = role === "manager" || role === "admin";

  const [movies, setMovies] = useState<MovieRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMovie, setEditingMovie] = useState<MovieRow | null>(null);
  const [form, setForm] = useState<MovieFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<MovieRow | null>(null);

  const loadMovies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/movies", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load movies.");
      setMovies(data.movies ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load movies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMovies();
  }, [loadMovies]);

  function openCreate() {
    setEditingMovie(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(movie: MovieRow) {
    setEditingMovie(movie);
    setForm({
      title: movie.title,
      genre: movie.genre,
      durationMin: String(movie.durationMin),
      rating: movie.rating,
      director: movie.director,
      synopsis: movie.synopsis,
      posterTone: movie.posterTone,
      status: movie.status,
      releaseDate: movie.releaseDate,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const url = editingMovie ? `/api/movies/${editingMovie.id}` : "/api/movies";
      const method = editingMovie ? "PATCH" : "POST";
      const res = await roleFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          durationMin: Number(form.durationMin),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not save movie.");
        return;
      }
      setModalOpen(false);
      await loadMovies();
    } catch {
      setFormError("Network error while saving movie.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(movie: MovieRow) {
    const res = await roleFetch(`/api/movies/${movie.id}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmDelete(null);
      await loadMovies();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Catalog Management
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            Movies Catalog
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Add titles, adjust release status, and update runtime metadata for scheduling.
          </p>
        </div>

        <button
          type="button"
          disabled={!canManage}
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
        >
          Add Movie
        </button>
      </div>

      {!canManage && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)] bg-[var(--accent-tint)] p-4 text-sm">
          <p>
            Viewing as <span className="font-mono-code font-semibold uppercase">{role}</span>. Editing the film catalog requires Manager or Admin permissions.
          </p>
          <button
            type="button"
            onClick={() => setRole("manager")}
            className="min-h-[44px] rounded-md bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-text)]"
          >
            Switch to Manager
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">Loading movies catalog...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadMovies()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : movies.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h2 className="font-display text-lg font-semibold">No movies in catalog</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Add your first film title to start scheduling showtimes.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)]"
            >
              Add Movie
            </button>
          )}
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Movies catalog table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Genre</th>
                <th>Rating</th>
                <th>Runtime</th>
                <th>Release</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {movies.map((m) => (
                <tr key={m.id}>
                  <th scope="row" data-label="Title">
                    <div className="font-semibold text-[var(--text)]">{m.title}</div>
                    <div className="text-xs text-[var(--text-muted)]">{m.director}</div>
                  </th>
                  <td data-label="Genre">{m.genre}</td>
                  <td data-label="Rating" className="font-mono-code">
                    {m.rating}
                  </td>
                  <td data-label="Runtime" className="font-mono-code">
                    {m.durationMin} min
                  </td>
                  <td data-label="Release" className="font-mono-code">
                    {m.releaseDate}
                  </td>
                  <td data-label="Status">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 font-mono-code text-xs font-semibold uppercase ${
                        m.status === "now_showing"
                          ? "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
                          : m.status === "coming_soon"
                          ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                          : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]"
                      }`}
                    >
                      {m.status.replace("_", " ")}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="flex flex-wrap justify-end gap-2 sm:justify-start">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => openEdit(m)}
                        className="min-h-[44px] rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text)] disabled:opacity-45"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => setConfirmDelete(m)}
                        className="min-h-[44px] rounded border border-[var(--danger)] px-3 text-xs font-semibold text-[var(--danger)] disabled:opacity-45"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMovie ? `Edit ${editingMovie.title}` : "Add Movie"}
        titleId="movie-form-title"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label htmlFor="mv-title" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Film Title
            </label>
            <input
              id="mv-title"
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Film title"
              className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mv-genre" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Genre
              </label>
              <input
                id="mv-genre"
                type="text"
                required
                value={form.genre}
                onChange={(e) => setForm({ ...form, genre: e.target.value })}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="mv-director" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Director
              </label>
              <input
                id="mv-director"
                type="text"
                required
                value={form.director}
                onChange={(e) => setForm({ ...form, director: e.target.value })}
                placeholder="Director name"
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="mv-duration" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Minutes
              </label>
              <input
                id="mv-duration"
                type="number"
                min="30"
                max="360"
                required
                value={form.durationMin}
                onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="mv-rating" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Rating
              </label>
              <select
                id="mv-rating"
                value={form.rating}
                onChange={(e) =>
                  setForm({ ...form, rating: e.target.value as MovieFormState["rating"] })
                }
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              >
                <option value="G">G</option>
                <option value="PG">PG</option>
                <option value="PG-13">PG-13</option>
                <option value="R">R</option>
              </select>
            </div>
            <div>
              <label htmlFor="mv-status" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Status
              </label>
              <select
                id="mv-status"
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as MovieFormState["status"] })
                }
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              >
                <option value="now_showing">Now Showing</option>
                <option value="coming_soon">Coming Soon</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mv-release" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Release Date
              </label>
              <input
                id="mv-release"
                type="date"
                required
                value={form.releaseDate}
                onChange={(e) => setForm({ ...form, releaseDate: e.target.value })}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="mv-tone" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Poster Palette
              </label>
              <select
                id="mv-tone"
                value={form.posterTone}
                onChange={(e) =>
                  setForm({ ...form, posterTone: e.target.value as PosterTone })
                }
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              >
                <option value="amber">Amber</option>
                <option value="crimson">Crimson</option>
                <option value="teal">Teal</option>
                <option value="emerald">Emerald</option>
                <option value="indigo">Indigo</option>
                <option value="slate">Slate</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mv-synopsis" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Synopsis
            </label>
            <textarea
              id="mv-synopsis"
              rows={3}
              required
              value={form.synopsis}
              onChange={(e) => setForm({ ...form, synopsis: e.target.value })}
              placeholder="Short description of the film..."
              className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-sm"
            />
          </div>

          {formError && (
            <div role="alert" className="rounded border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-xs font-medium text-[var(--danger)]">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-4 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)]"
            >
              {saving ? "Saving..." : editingMovie ? "Update Movie" : "Create Movie"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Delete Movie?"
        titleId="delete-movie-title"
      >
        {confirmDelete && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--text-muted)]">
              Deleting <span className="font-semibold text-[var(--text)]">{confirmDelete.title}</span> also removes its scheduled showtimes and bookings.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmDelete(null)}
                className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-4 font-medium"
              >
                Keep Movie
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(confirmDelete)}
                className="min-h-[44px] rounded-md bg-[var(--danger)] px-4 font-semibold text-[#0D0F12]"
              >
                Delete Movie
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
