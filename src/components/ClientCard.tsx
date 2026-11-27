import { Building2, CalendarClock, Copy, Instagram, MessageCircle, Pencil, Phone, Trash2 } from 'lucide-react';
import { STATUS_LIST } from '../types/client.ts';
import type { Client, ClientStatus } from '../types/client.ts';
import { formatFollowUp, instagramUrl, isFollowUpDue, telUrl, whatsappUrl } from '../utils/clientUtils.ts';

interface Props {
  client: Client;
  isConfirmingDelete: boolean;
  onStatusChange: (id: string, status: ClientStatus) => void;
  onCopyPhone: (phone: string) => void;
  onEdit: (client: Client) => void;
  onRequestDelete: (id: string) => void;
  onConfirmDelete: (id: string) => void;
  onCancelDelete: () => void;
}

const actionBtn =
  'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[#D8DEE8] dark:border-[#2A313D] text-sm font-medium hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition-colors cursor-pointer';

export function ClientCard({
  client,
  isConfirmingDelete,
  onStatusChange,
  onCopyPhone,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: Props) {
  const due = isFollowUpDue(client);
  const followUp = formatFollowUp(client.followUp, client.followUpTime);

  return (
    <article
      className={`rounded-2xl border bg-white dark:bg-[#161B23] p-4 flex flex-col gap-3 ${
        due ? 'border-[#F2C879] dark:border-[#5B4515]' : 'border-[#D8DEE8] dark:border-[#2A313D]'
      } ${client.status === 'lost' ? 'opacity-70' : ''}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold leading-tight break-words">{client.name || 'Unnamed'}</h3>
          {(client.company || client.service) && (
            <p className="mt-0.5 text-sm text-[#566173] dark:text-[#9AA3B3] flex items-center gap-1.5 break-words">
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>{[client.company, client.service].filter(Boolean).join(' · ')}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => onEdit(client)} aria-label={`Edit ${client.name}`} className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] cursor-pointer">
            <Pencil className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => onRequestDelete(client.id)} aria-label={`Delete ${client.name}`} className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] cursor-pointer">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {isConfirmingDelete && (
        <div role="alertdialog" aria-label="Confirm delete" className="rounded-xl bg-[#FDECEC] dark:bg-[#2D1517] border border-[#F3B8B8] dark:border-[#6B2A2E] p-3 flex flex-wrap items-center gap-2">
          <span className="text-sm flex-1 min-w-[140px]">Delete this client?</span>
          <button type="button" onClick={onCancelDelete} className={actionBtn}>Cancel</button>
          <button type="button" onClick={() => onConfirmDelete(client.id)} className="inline-flex items-center justify-center min-h-[40px] px-3 rounded-lg bg-[#C62828] text-white text-sm font-semibold cursor-pointer">Delete</button>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <select
          value={client.status}
          onChange={(e) => onStatusChange(client.id, e.target.value as ClientStatus)}
          aria-label={`Status for ${client.name}`}
          className="min-h-[36px] px-2.5 rounded-lg bg-[#E1E7FB] dark:bg-[#232C52] text-[#2A45CF] dark:text-[#AEBCFF] text-sm font-medium border-0 cursor-pointer"
        >
          {STATUS_LIST.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        {followUp && (
          <span className={`inline-flex items-center gap-1.5 text-sm ${due ? 'text-[#B45309] dark:text-[#F5C766] font-semibold' : 'text-[#566173] dark:text-[#9AA3B3]'}`}>
            <CalendarClock className="w-4 h-4" />
            {followUp}
          </span>
        )}
      </div>

      {client.phone && (
        <button
          type="button"
          onClick={() => onCopyPhone(client.phone)}
          title="Copy number"
          className="self-start inline-flex items-center gap-2 text-sm tabular-nums text-[#566173] dark:text-[#9AA3B3] hover:text-inherit cursor-pointer"
        >
          <span>{client.phone}</span>
          <Copy className="w-3.5 h-3.5" />
        </button>
      )}

      {(client.discussed || client.nextStep || client.agenda || client.notes) && (
        <dl className="text-sm flex flex-col gap-1.5">
          {([
            ['Discussed', client.discussed],
            ['Next step', client.nextStep],
            ['Agenda', client.agenda],
            ['Notes', client.notes],
          ] as const).map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#566173] dark:text-[#9AA3B3]">{label}</dt>
                <dd className="whitespace-pre-wrap break-words">{value}</dd>
              </div>
            ) : null
          )}
        </dl>
      )}

      <div className="flex flex-wrap gap-2 mt-auto">
        {client.phone && (
          <>
            <a href={telUrl(client.phone)} className={actionBtn}><Phone className="w-4 h-4" />Call</a>
            <a href={whatsappUrl(client.phone)} target="_blank" rel="noopener noreferrer" className={actionBtn}><MessageCircle className="w-4 h-4" />WhatsApp</a>
          </>
        )}
        {client.instagram && (
          <a href={instagramUrl(client.instagram)} target="_blank" rel="noopener noreferrer" className={actionBtn}><Instagram className="w-4 h-4" />Instagram</a>
        )}
      </div>
    </article>
  );
}
