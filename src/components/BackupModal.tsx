import { useEffect, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import type { Client } from '../types/client.ts';
import { normalizeClient } from '../utils/clientUtils.ts';

interface Props {
  isOpen: boolean;
  clients: Client[];
  onClose: () => void;
  onImportClients: (clients: Client[]) => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function BackupModal({ isOpen, clients, onClose, onImportClients }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (isOpen) setMessage('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const exportBackup = () => {
    const payload = { app: 'clientbook', version: 2, exportedAt: new Date().toISOString(), clients };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMessage(`Exported ${clients.length} client${clients.length === 1 ? '' : 's'}.`);
  };

  const importFile = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      setMessage('That file is too large.');
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { clients?: unknown }).clients)
          ? (parsed as { clients: unknown[] }).clients
          : null;
      if (!list) {
        setMessage('This does not look like a Clientbook backup.');
        return;
      }
      const valid = list.map((item) => normalizeClient(item)).filter((c): c is Client => c !== null);
      if (valid.length === 0) {
        setMessage('No clients were found in that file.');
        return;
      }
      onImportClients(valid);
      onClose();
    } catch {
      setMessage('Could not read that file. Choose a Clientbook backup (.json).');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/50 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Backup and transfer" className="w-full sm:max-w-[460px] rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#161B23] border border-[#D8DEE8] dark:border-[#2A313D] p-5 flex flex-col gap-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Backup &amp; transfer</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-[#566173] dark:text-[#9AA3B3]">
          Download a copy of your clients, or import a backup file. Imported clients are added to your own account only.
        </p>
        <button type="button" onClick={exportBackup} className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] font-semibold text-sm cursor-pointer">
          <Download className="w-4 h-4" /> Export backup
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] font-semibold text-sm cursor-pointer hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430]">
          <Upload className="w-4 h-4" /> Import backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
        {message && <p role="status" className="text-sm">{message}</p>}
      </div>
    </div>
  );
}
