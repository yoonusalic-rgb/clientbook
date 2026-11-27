import { useMemo } from 'react';
import { BellRing } from 'lucide-react';
import { formatFollowUp, isFollowUpDue } from '../utils/clientUtils.ts';
import type { Client } from '../types/client.ts';

interface Props {
  clients: Client[];
  onEditClient: (client: Client) => void;
}

export function DueFollowUpsBand({ clients, onEditClient }: Props) {
  const due = useMemo(
    () =>
      clients
        .filter((c) => isFollowUpDue(c))
        .sort((a, b) => (a.followUp + a.followUpTime).localeCompare(b.followUp + b.followUpTime)),
    [clients]
  );

  if (due.length === 0) return null;

  return (
    <section
      aria-label="Follow-ups due"
      className="rounded-2xl border border-[#F2C879] dark:border-[#5B4515] bg-[#FFF6E0] dark:bg-[#2A2210] px-4 py-3.5"
    >
      <div className="flex items-center gap-2 font-semibold text-sm text-[#7A5200] dark:text-[#F5C766]">
        <BellRing className="w-4 h-4" />
        <span>
          {due.length} follow-up{due.length === 1 ? '' : 's'} due
        </span>
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {due.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onEditClient(c)}
              className="inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#161B23] border border-[#F2C879] dark:border-[#5B4515] text-sm cursor-pointer hover:brightness-95"
            >
              <span className="font-medium">{c.name || c.phone}</span>
              <span className="text-xs text-[#7A5200] dark:text-[#F5C766]">
                {formatFollowUp(c.followUp, c.followUpTime)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
