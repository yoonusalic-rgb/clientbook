import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import { STATUS_LIST } from '../types/client.ts';
import type { Client, ClientStatus } from '../types/client.ts';
import { cleanInstagram, newId } from '../utils/clientUtils.ts';

interface Props {
  isOpen: boolean;
  editingClient: Client | null;
  onClose: () => void;
  onSave: (record: Client, isEdit: boolean) => void;
}

interface FormState {
  name: string;
  phone: string;
  company: string;
  service: string;
  instagram: string;
  status: ClientStatus;
  followUp: string;
  followUpTime: string;
  discussed: string;
  nextStep: string;
  agenda: string;
  notes: string;
}

const EMPTY: FormState = {
  name: '', phone: '', company: '', service: '', instagram: '', status: 'lead',
  followUp: '', followUpTime: '', discussed: '', nextStep: '', agenda: '', notes: '',
};

const input =
  'w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-[#0D1117] border border-[#D8DEE8] dark:border-[#2A313D] text-base focus-visible:outline-2 focus-visible:outline-[#2A45CF] dark:focus-visible:outline-[#8FA2FF]';
const label = 'flex flex-col gap-1.5 text-sm font-medium';

export function ClientFormModal({ isOpen, editingClient, onClose, onSave }: Props) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState('');
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setForm(editingClient ? { ...EMPTY, ...editingClient } : EMPTY);
    const t = window.setTimeout(() => firstRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [isOpen, editingClient]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const phone = form.phone.trim();
    if (!name && !phone) {
      setError('Enter a name or a phone number.');
      return;
    }
    const now = Date.now();
    const record: Client = {
      id: editingClient?.id ?? newId(),
      name,
      phone,
      company: form.company.trim(),
      service: form.service.trim(),
      instagram: cleanInstagram(form.instagram),
      status: form.status,
      followUp: form.followUp,
      followUpTime: form.followUp ? form.followUpTime : '',
      discussed: form.discussed.trim(),
      nextStep: form.nextStep.trim(),
      agenda: form.agenda.trim(),
      notes: form.notes.trim(),
      createdAt: editingClient?.createdAt ?? now,
      updatedAt: now,
    };
    onSave(record, Boolean(editingClient));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/50 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label={editingClient ? 'Edit client' : 'Add client'}
        className="w-full sm:max-w-[560px] max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#161B23] border border-[#D8DEE8] dark:border-[#2A313D] p-5 flex flex-col gap-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))]"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{editingClient ? 'Edit client' : 'Add client'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={label}>Name
            <input ref={firstRef} className={input} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={200} autoComplete="off" />
          </label>
          <label className={label}>Phone / WhatsApp
            <input className={input} type="tel" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={40} autoComplete="off" />
          </label>
          <label className={label}>Company
            <input className={input} value={form.company} onChange={(e) => set('company', e.target.value)} maxLength={200} autoComplete="off" />
          </label>
          <label className={label}>Service
            <input className={input} value={form.service} onChange={(e) => set('service', e.target.value)} maxLength={200} autoComplete="off" />
          </label>
          <label className={label}>Instagram
            <input className={input} value={form.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="handle" maxLength={200} autoCapitalize="none" autoComplete="off" />
          </label>
          <label className={label}>Status
            <select className={input} value={form.status} onChange={(e) => set('status', e.target.value as ClientStatus)}>
              {STATUS_LIST.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className={label}>Follow-up date
            <input className={input} type="date" value={form.followUp} onChange={(e) => set('followUp', e.target.value)} />
          </label>
          <label className={label}>Follow-up time
            <input className={input} type="time" value={form.followUpTime} onChange={(e) => set('followUpTime', e.target.value)} disabled={!form.followUp} />
          </label>
        </div>

        {([
          ['discussed', 'What was discussed'],
          ['nextStep', 'Next step'],
          ['agenda', 'Agenda'],
          ['notes', 'Notes'],
        ] as const).map(([key, text]) => (
          <label key={key} className={label}>{text}
            <textarea className={`${input} min-h-[76px]`} value={form[key]} onChange={(e) => set(key, e.target.value)} maxLength={10000} />
          </label>
        ))}

        {error && <p role="alert" className="text-sm text-[#C62828] dark:text-[#FF8A8A]">{error}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="min-h-[44px] px-5 rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] text-sm font-medium cursor-pointer">Cancel</button>
          <button type="submit" className="min-h-[44px] px-5 rounded-xl bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] text-sm font-semibold cursor-pointer">Save</button>
        </div>
      </form>
    </div>
  );
}
