import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { cx } from '../../utils/format';

/** Inline quantity editor used in the inventory table and product modal. */
export function StockEditor({ value, unit, onSave, modified, className }: { value: number; unit: string; onSave: (n: number) => void; modified?: boolean; className?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(String(value));
      window.setTimeout(() => input.current?.select(), 0);
    }
  }, [editing, value]);

  const n = Number(draft);
  const valid = draft.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100000;

  const save = () => {
    if (!valid) return;
    onSave(Math.round(n * 100) / 100);
    setEditing(false);
  };

  if (!editing) {
    return (
      <span className={cx('inline-flex items-center gap-1.5', className)}>
        <span className="font-semibold tabular-nums text-slate-900">{value}</span>
        <span className="text-xs text-slate-500">{unit}</span>
        {modified && <span className="rounded bg-blue-50 px-1 text-[10px] font-semibold text-blue-700" title="Edited locally for demonstration">edited</span>}
        <button onClick={() => setEditing(true)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600" aria-label="Edit stock quantity" title="Edit stock quantity">
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  }
  return (
    <span className={cx('inline-flex items-center gap-1', className)}>
      <input
        ref={input}
        type="number"
        min={0}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape') setEditing(false);
        }}
        aria-label="New stock quantity"
        aria-invalid={!valid}
        className={cx('h-7 w-20 rounded border px-2 text-sm tabular-nums focus:outline-none focus:ring-2', valid ? 'border-slate-300 focus:ring-blue-500/30' : 'border-red-400 focus:ring-red-500/30')}
      />
      <button onClick={save} disabled={!valid} className="rounded p-1 text-emerald-600 hover:bg-emerald-50 disabled:text-slate-300" aria-label="Save quantity">
        <Check className="h-4 w-4" />
      </button>
      <button onClick={() => setEditing(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Cancel edit">
        <X className="h-4 w-4" />
      </button>
    </span>
  );
}
