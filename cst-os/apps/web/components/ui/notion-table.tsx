"use client";

import { useState, useRef, useEffect, ReactNode, KeyboardEvent } from "react";
import { Plus, ChevronRight, Settings2, Trash2, X, Check } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────

export interface Column<T> {
  key: string;
  header: string;
  width?: number;
  render: (row: T) => ReactNode;
}

export interface CustomFieldDef {
  id: string;
  label: string;
  fieldKey: string;
  fieldType: string;
  options?: { value: string; label: string; color: string }[];
}

export interface CustomFieldValue {
  fieldId: string;
  entityId: string;
  value: unknown;
  field: CustomFieldDef;
}

const FIELD_TYPES = [
  { value: "text",         label: "Text" },
  { value: "long_text",    label: "Long Text" },
  { value: "number",       label: "Number" },
  { value: "decimal",      label: "Decimal" },
  { value: "select",       label: "Select" },
  { value: "multi_select", label: "Multi-Select" },
  { value: "date",         label: "Date" },
  { value: "boolean",      label: "Checkbox" },
  { value: "url",          label: "URL" },
  { value: "email",        label: "Email" },
  { value: "phone",        label: "Phone" },
];

const OPTION_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899",
  "#6b7280",
];

// ── Field value renderer ───────────────────────────────────────────────────────

export function renderFieldValue(value: unknown, fieldType: string, options?: CustomFieldDef["options"]): ReactNode {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground/40">—</span>;

  switch (fieldType) {
    case "boolean":
      return value ? <Check className="w-4 h-4 text-green-600" strokeWidth={2} /> : <span className="text-muted-foreground/40">—</span>;
    case "select": {
      const opt = options?.find((o) => o.value === String(value));
      if (!opt) return <span className="text-sm">{String(value)}</span>;
      return (
        <span
          className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium text-white"
          style={{ backgroundColor: opt.color }}
        >
          {opt.label}
        </span>
      );
    }
    case "multi_select": {
      const vals = Array.isArray(value) ? (value as string[]) : [String(value)];
      return (
        <div className="flex flex-wrap gap-1">
          {vals.map((v) => {
            const opt = options?.find((o) => o.value === v);
            return (
              <span key={v} className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: opt?.color ?? "#6b7280" }}>
                {opt?.label ?? v}
              </span>
            );
          })}
        </div>
      );
    }
    case "date":
      return <span className="text-sm">{new Date(String(value)).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}</span>;
    case "url":
      return <a href={String(value)} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline truncate max-w-[200px]">{String(value)}</a>;
    default:
      return <span className="text-sm truncate">{String(value)}</span>;
  }
}

// ── Field value editor ─────────────────────────────────────────────────────────

export function FieldValueEditor({
  field, value, onChange,
}: {
  field: CustomFieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const cls = "w-full text-sm border border-input rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-ring bg-white";

  switch (field.fieldType) {
    case "boolean":
      return (
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-input" />
      );
    case "select":
      return (
        <select value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={cls}>
          <option value="">—</option>
          {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case "number":
    case "decimal":
      return <input type="number" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={cls} />;
    case "date":
      return <input type="date" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={cls} />;
    case "long_text":
      return <textarea value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} rows={3} className={cn(cls, "resize-none")} />;
    default:
      return <input type="text" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={cls} />;
  }
}

// ── Add Field Popover ──────────────────────────────────────────────────────────

interface AddFieldPopoverProps {
  onAdd: (label: string, fieldType: string, options: { value: string; label: string; color: string }[]) => Promise<void>;
  onClose: () => void;
}

function AddFieldPopover({ onAdd, onClose }: AddFieldPopoverProps) {
  const [label, setLabel] = useState("");
  const [fieldType, setFieldType] = useState("text");
  const [options, setOptions] = useState<{ value: string; label: string; color: string }[]>([]);
  const [newOpt, setNewOpt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [colorPickerIdx, setColorPickerIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);

  function addOption() {
    if (!newOpt.trim()) return;
    const val = newOpt.toLowerCase().replace(/\s+/g, "_");
    const color = OPTION_COLORS[options.length % OPTION_COLORS.length];
    setOptions((p) => [...p, { value: val, label: newOpt.trim(), color }]);
    setNewOpt("");
  }

  function changeOptionColor(idx: number, color: string) {
    setOptions((p) => p.map((o, i) => i === idx ? { ...o, color } : o));
    setColorPickerIdx(null);
  }

  async function handleSave() {
    if (!label.trim()) return;
    setError("");
    setSaving(true);
    try {
      await onAdd(label.trim(), fieldType, options);
      onClose();
    } catch (err: any) {
      setError(err?.message ?? "Failed to create field");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div ref={ref} className="absolute top-full right-0 mt-1 w-80 bg-white rounded-lg border border-border shadow-modal z-50 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">New Property</span>
        <button onClick={onClose}><X className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} /></button>
      </div>

      {error && (
        <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5">{error}</div>
      )}

      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1">Name</label>
        <input
          autoFocus
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") onClose(); }}
          className="w-full h-7 px-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
          placeholder="Property name..."
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1">Type</label>
        <div className="grid grid-cols-2 gap-1">
          {FIELD_TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => setFieldType(t.value)}
              className={cn(
                "text-left px-2 py-1 text-xs rounded transition-colors",
                fieldType === t.value ? "bg-blue-600 text-white" : "hover:bg-gray-100 text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {(fieldType === "select" || fieldType === "multi_select") && (
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Options</label>
          <div className="flex flex-col gap-1 mb-2">
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2 group">
                {/* Clickable color dot */}
                <div className="relative flex-shrink-0">
                  <button
                    title="Change color"
                    onClick={() => setColorPickerIdx(colorPickerIdx === i ? null : i)}
                    className="w-4 h-4 rounded-sm border border-black/10 hover:scale-110 transition-transform"
                    style={{ backgroundColor: o.color }}
                  />
                  {colorPickerIdx === i && (
                    <div className="absolute left-0 top-5 z-50 bg-white border border-border rounded shadow-md p-1.5 flex flex-wrap gap-1 w-28">
                      {OPTION_COLORS.map((c) => (
                        <button
                          key={c}
                          onClick={() => changeOptionColor(i, c)}
                          className={cn("w-4 h-4 rounded-sm border border-black/10 hover:scale-110 transition-transform", o.color === c && "ring-2 ring-offset-1 ring-blue-500")}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-xs flex-1">{o.label}</span>
                <button onClick={() => setOptions((p) => p.filter((_, j) => j !== i))} className="opacity-0 group-hover:opacity-100 transition-opacity">
                  <X className="w-3 h-3 text-muted-foreground" strokeWidth={2} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-1">
            <input
              type="text"
              value={newOpt}
              onChange={(e) => setNewOpt(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOption(); } }}
              className="flex-1 h-6 px-2 text-xs border border-input rounded focus:outline-none"
              placeholder="Add option..."
            />
            <button onClick={addOption} className="h-6 px-2 text-xs bg-gray-100 rounded hover:bg-gray-200">Add</button>
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-1 border-t border-border">
        <button onClick={onClose} className="flex-1 h-7 text-xs rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
        <button
          onClick={handleSave}
          disabled={!label.trim() || saving}
          className="flex-1 h-7 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {saving ? "Saving..." : "Create"}
        </button>
      </div>
    </div>
  );
}

// ── Main NotionTable component ─────────────────────────────────────────────────

interface NotionTableProps<T> {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  getKey: (row: T) => string;
  /** If provided, clicking any row calls this. */
  onRowClick?: (row: T) => void;
  /** If provided, renders in a hover-visible actions cell at the end of each row. */
  rowActions?: (row: T) => ReactNode;
  // Inline new row
  newRowPlaceholder?: string;
  onNewRowSubmit?: (value: string) => Promise<void>;
  // Custom fields
  customFields?: CustomFieldDef[];
  getCustomValues?: (row: T) => CustomFieldValue[];
  onAddField?: (label: string, fieldType: string, options: { value: string; label: string; color: string }[]) => Promise<void>;
  canManageFields?: boolean;
  emptyMessage?: string;
}

export function NotionTable<T>({
  columns, data, loading, getKey, onRowClick, rowActions,
  newRowPlaceholder = "New entry...", onNewRowSubmit,
  customFields = [], getCustomValues,
  onAddField, canManageFields,
  emptyMessage = "No entries yet.",
}: NotionTableProps<T>) {
  const [addingRow, setAddingRow] = useState(false);
  const [newRowValue, setNewRowValue] = useState("");
  const [submittingRow, setSubmittingRow] = useState(false);
  const [showAddField, setShowAddField] = useState(false);
  const newRowRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (addingRow) newRowRef.current?.focus();
  }, [addingRow]);

  async function submitNewRow() {
    if (!newRowValue.trim() || !onNewRowSubmit) return;
    setSubmittingRow(true);
    try {
      await onNewRowSubmit(newRowValue.trim());
      setNewRowValue("");
      setAddingRow(false);
    } finally {
      setSubmittingRow(false);
    }
  }

  function handleNewRowKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") submitNewRow();
    if (e.key === "Escape") { setAddingRow(false); setNewRowValue(""); }
  }

  const colCount = columns.length + customFields.length + 2; // +2 for expand col + add-field col

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full border-collapse text-sm">
          {/* Header — always visible */}
          <thead>
            <tr className="border-b-2 border-border bg-white sticky top-0 z-10">
              {/* Expand col */}
              <th className="w-8 border-r border-border/40" />
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={{ width: col.width }}
                  className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide border-r border-border/40 whitespace-nowrap"
                >
                  {col.header}
                </th>
              ))}
              {customFields.map((cf) => (
                <th
                  key={cf.id}
                  className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide border-r border-border/40 whitespace-nowrap"
                >
                  {cf.label}
                </th>
              ))}
              {/* Add field col */}
              <th className="px-2 py-2 relative">
                {canManageFields && onAddField && (
                  <>
                    <button
                      onClick={() => setShowAddField((v) => !v)}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Add field</span>
                    </button>
                    {showAddField && (
                      <AddFieldPopover
                        onAdd={onAddField}
                        onClose={() => setShowAddField(false)}
                      />
                    )}
                  </>
                )}
              </th>
            </tr>
          </thead>

          <tbody>
            {/* Loading skeleton */}
            {loading && (
              <>
                {[1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-border/60">
                    <td className="w-8 px-2 py-2.5 border-r border-border/40" />
                    {columns.map((col) => (
                      <td key={col.key} className="px-3 py-2.5 border-r border-border/40">
                        <div className="h-4 bg-gray-100 rounded animate-pulse" style={{ width: `${60 + i * 15}%` }} />
                      </td>
                    ))}
                    {customFields.map((cf) => (
                      <td key={cf.id} className="px-3 py-2.5 border-r border-border/40">
                        <div className="h-4 bg-gray-100 rounded animate-pulse w-1/2" />
                      </td>
                    ))}
                    <td />
                  </tr>
                ))}
              </>
            )}

            {/* Empty state (inside table) */}
            {!loading && data.length === 0 && (
              <tr className="border-b border-border/60">
                <td colSpan={colCount} className="px-6 py-10 text-center text-sm text-muted-foreground">
                  {emptyMessage}
                </td>
              </tr>
            )}

            {/* Data rows */}
            {!loading && data.map((row) => {
              const key = getKey(row);
              const customVals = getCustomValues?.(row) ?? [];

              return (
                <tr
                  key={key}
                  className={cn(
                    "border-b border-border/60 hover:bg-blue-50/20 transition-colors group",
                    onRowClick && "cursor-pointer",
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {/* First col: chevron (when onRowClick) or empty */}
                  <td className="w-8 border-r border-border/40 px-1.5 text-center">
                    {onRowClick && (
                      <ChevronRight
                        className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity mx-auto"
                        strokeWidth={2}
                      />
                    )}
                  </td>
                  {/* Core columns */}
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className="px-3 py-2.5 border-r border-border/40 max-w-[240px]"
                      onClick={onRowClick ? (e) => e.stopPropagation() : undefined}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                  {/* Custom field columns */}
                  {customFields.map((cf) => {
                    const val = customVals.find((v) => v.fieldId === cf.id);
                    return (
                      <td key={cf.id} className="px-3 py-2.5 border-r border-border/40 max-w-[200px]">
                        {renderFieldValue(val?.value, cf.fieldType, cf.options)}
                      </td>
                    );
                  })}
                  {/* Row actions (⋯ or custom) */}
                  <td className="px-2 py-2 w-10 text-right" onClick={(e) => e.stopPropagation()}>
                    {rowActions && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex justify-end">
                        {rowActions(row)}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}

            {/* Inline new row */}
            {addingRow && (
              <tr className="border-b border-border/60 bg-blue-50/10">
                <td className="w-8 border-r border-border/40" />
                <td colSpan={colCount - 1} className="px-3 py-1.5">
                  <input
                    ref={newRowRef}
                    type="text"
                    value={newRowValue}
                    onChange={(e) => setNewRowValue(e.target.value)}
                    onKeyDown={handleNewRowKey}
                    placeholder={newRowPlaceholder}
                    disabled={submittingRow}
                    className="w-full text-sm bg-transparent focus:outline-none placeholder:text-muted-foreground/50 disabled:opacity-50"
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom: "+ New" */}
      {onNewRowSubmit && (
        <div className="flex items-center gap-1 px-4 py-2 border-t border-border/60 bg-white flex-shrink-0">
          {addingRow ? (
            <div className="flex items-center gap-2">
              <button
                onClick={submitNewRow}
                disabled={!newRowValue.trim() || submittingRow}
                className="text-xs text-blue-600 font-medium hover:text-blue-700 disabled:opacity-40"
              >
                {submittingRow ? "Saving..." : "Save"}
              </button>
              <span className="text-muted-foreground/40 text-xs">or</span>
              <button onClick={() => { setAddingRow(false); setNewRowValue(""); }} className="text-xs text-muted-foreground hover:text-foreground">
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAddingRow(true)}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              New
            </button>
          )}
        </div>
      )}
    </div>
  );
}
