import { useMemo } from 'react';
import { isFollowUpDue } from '../utils/clientUtils.ts';
import type { Client } from '../types/client.ts';

export function StatsStrip({ clients }: { clients: Client[] }) {
  const stats = useMemo(() => {
    const open = clients.filter((c) => c.status !== 'lost').length;
    const active = clients.filter((c) => c.status === 'active').length;
    const proposals = clients.filter((c) => c.status === 'proposal').length;
    const due = clients.filter((c) => isFollowUpDue(c)).length;
    return [
      { label: 'Total clients', value: clients.length },
      { label: 'Open', value: open },
      { label: 'Active', value: active },
      { label: 'Proposals', value: proposals },
      { label: 'Follow-ups due', value: due },
    ];
  }, [clients]);

  return (
    <section aria-label="Summary" className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] px-3.5 py-3"
        >
          <div className="font-display text-2xl font-bold tabular-nums">{s.value}</div>
          <div className="text-xs text-[#566173] dark:text-[#9AA3B3]">{s.label}</div>
        </div>
      ))}
    </section>
  );
}
