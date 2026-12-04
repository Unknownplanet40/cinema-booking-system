"use client";

import { useCallback, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { useRole } from "@/components/RoleProvider";
import { RefreshIcon } from "@/components/icons";
import { getRowLetters, parseVipRows } from "@/lib/seats";

type HallRow = {
  id: number;
  name: string;
  screenType: "Standard" | "IMAX" | "Dolby";
  rowsCount: number;
  colsCount: number;
  vipRows: string;
};

export default function HallsPage() {
  const { role, setRole, roleFetch } = useRole();
  const canManage = role === "manager" || role === "admin";

  const [halls, setHalls] = useState<HallRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHall, setEditingHall] = useState<HallRow | null>(null);
  const [name, setName] = useState("");
  const [screenType, setScreenType] = useState<"Standard" | "IMAX" | "Dolby">("Standard");
  const [rowsCount, setRowsCount] = useState("6");
  const [colsCount, setColsCount] = useState("8");
  const [vipRows, setVipRows] = useState("E,F");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadHalls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/halls", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load halls.");
      setHalls(data.halls ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load halls.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHalls();
  }, [loadHalls]);

  function openCreate() {
    setEditingHall(null);
    setName("");
    setScreenType("Standard");
    setRowsCount("6");
    setColsCount("8");
    setVipRows("E,F");
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(hall: HallRow) {
    setEditingHall(hall);
    setName(hall.name);
    setScreenType(hall.screenType);
    setRowsCount(String(hall.rowsCount));
    setColsCount(String(hall.colsCount));
    setVipRows(hall.vipRows);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const url = editingHall ? `/api/halls/${editingHall.id}` : "/api/halls";
      const method = editingHall ? "PATCH" : "POST";
      const res = await roleFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          screenType,
          rowsCount: Number(rowsCount),
          colsCount: Number(colsCount),
          vipRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not save hall.");
        return;
      }
      setModalOpen(false);
      await loadHalls();
    } catch {
      setFormError("Network error while saving hall.");
    } finally {
      setSaving(false);
    }
  }

  const previewRows = getRowLetters(Number(rowsCount) || 6);
  const previewCols = Math.max(4, Math.min(18, Number(colsCount) || 8));
  const previewVip = parseVipRows(vipRows);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Auditorium Configuration
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            Halls &amp; Screens
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Configure auditorium dimensions, projection formats, and VIP row tiers.
          </p>
        </div>

        <button
          type="button"
          disabled={!canManage}
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
        >
          Add Hall
        </button>
      </div>

      {!canManage && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)] bg-[var(--accent-tint)] p-4 text-sm">
          <p>
            Viewing as <span className="font-mono-code font-semibold uppercase">{role}</span>. Modifying auditorium layouts requires Manager or Admin permissions.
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
          <p className="text-sm font-medium">Loading auditorium halls...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadHalls()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : halls.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h2 className="font-display text-lg font-semibold">No auditorium halls configured</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Create an auditorium screen to schedule movie showtimes.
          </p>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Auditorium halls table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Hall Name</th>
                <th>Format</th>
                <th>Grid</th>
                <th>Capacity</th>
                <th>VIP Rows</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {halls.map((h) => (
                <tr key={h.id}>
                  <th scope="row" data-label="Hall Name" className="font-semibold text-[var(--text)]">
                    {h.name}
                  </th>
                  <td data-label="Format">
                    <span className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono-code text-xs">
                      {h.screenType}
                    </span>
                  </td>
                  <td data-label="Grid" className="font-mono-code">
                    {h.rowsCount} rows x {h.colsCount} cols
                  </td>
                  <td data-label="Capacity" className="font-mono-code font-semibold">
                    {h.rowsCount * h.colsCount} seats
                  </td>
                  <td data-label="VIP Rows" className="font-mono-code text-[var(--accent)]">
                    {h.vipRows || "None"}
                  </td>
                  <td data-label="Actions">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => openEdit(h)}
                      className="min-h-[44px] rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text)] disabled:opacity-45"
                    >
                      Edit Layout
                    </button>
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
        title={editingHall ? `Edit ${editingHall.name}` : "Add Auditorium Hall"}
        titleId="hall-form-title"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="hl-name" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Hall Name
              </label>
              <input
                id="hl-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Hall 4: Studio"
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="hl-type" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Screen Format
              </label>
              <select
                id="hl-type"
                value={screenType}
                onChange={(e) => setScreenType(e.target.value as HallRow["screenType"])}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              >
                <option value="Standard">Standard</option>
                <option value="IMAX">IMAX</option>
                <option value="Dolby">Dolby</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="hl-rows" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Rows (2-16)
              </label>
              <input
                id="hl-rows"
                type="number"
                min="2"
                max="16"
                required
                value={rowsCount}
                onChange={(e) => setRowsCount(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="hl-cols" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Cols (4-18)
              </label>
              <input
                id="hl-cols"
                type="number"
                min="4"
                max="18"
                required
                value={colsCount}
                onChange={(e) => setColsCount(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="hl-vip" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                VIP Rows
              </label>
              <input
                id="hl-vip"
                type="text"
                value={vipRows}
                onChange={(e) => setVipRows(e.target.value)}
                placeholder="E,F"
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
          </div>

          {/* Live mini-grid preview */}
          <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            <p className="mb-2 font-mono-code text-xs text-[var(--text-muted)]">
              Preview ({previewRows.length * previewCols} seats)
            </p>
            <div className="flex flex-col items-center gap-1 overflow-x-auto">
              {previewRows.map((letter) => {
                const isVip = previewVip.has(letter);
                return (
                  <div key={letter} className="flex items-center gap-1">
                    <span className="font-mono-code w-4 text-[10px] text-[var(--text-muted)]">
                      {letter}
                    </span>
                    {Array.from({ length: previewCols }, (_, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-[2px] ${
                          isVip
                            ? "bg-[var(--accent)]"
                            : "border border-[var(--border-strong)] bg-[var(--surface)]"
                        }`}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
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
              {saving ? "Saving..." : editingHall ? "Update Hall" : "Create Hall"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
