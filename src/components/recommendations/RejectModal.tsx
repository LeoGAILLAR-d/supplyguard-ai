import { useEffect, useState } from 'react';
import { XCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { inputCls } from '../ui/Misc';
import type { RecommendationView } from '../../types';

const QUICK = ['Already handled manually', 'Not feasible today', 'Data appears incorrect', 'Prefer a different supplier'];

export function RejectModal({ view, onClose, onConfirm }: { view: RecommendationView | null; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  useEffect(() => setReason(''), [view?.key]);
  return (
    <Modal
      open={!!view}
      onClose={onClose}
      size="sm"
      title="Reject recommendation"
      subtitle={view?.option.title}
      icon={<XCircle className="h-5 w-5 text-slate-500" />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => onConfirm(reason)}>
            Reject recommendation
          </Button>
        </>
      }
    >
      <label className="block text-xs font-semibold text-slate-700" htmlFor="reject-reason">
        Reason <span className="font-normal text-slate-400">(optional)</span>
      </label>
      <textarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={`${inputCls} mt-1.5 h-auto py-2`} placeholder="Why is this recommendation not suitable?" />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button key={q} onClick={() => setReason(q)} className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-slate-300 hover:bg-slate-50">
            {q}
          </button>
        ))}
      </div>
    </Modal>
  );
}
