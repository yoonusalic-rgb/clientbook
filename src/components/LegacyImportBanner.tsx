import { useState } from 'react';
import { Loader2 } from 'lucide-react';

interface Props {
  count: number;
  onImport: () => Promise<void>;
  onDismiss: () => void;
}

/** Offered once to the first user who signs in on a device that has pre-account clients. */
export function LegacyImportBanner({ count, onImport, onDismiss }: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <section
      aria-label="Existing clients found on this device"
      className="rounded-2xl border border-[#B9C6FF] dark:border-[#33407A] bg-[#EEF1FF] dark:bg-[#1B2140] px-4 py-3.5 flex flex-wrap items-center gap-3"
    >
      <p className="text-sm flex-1 min-w-[220px]">
        <strong>
          {count} client{count === 1 ? '' : 's'}
        </strong>{' '}
        saved on this device before accounts were added. Add them to your account? Your original copy stays on this device untouched.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onDismiss}
          disabled={busy}
          className="min-h-[40px] px-4 rounded-lg border border-[#B9C6FF] dark:border-[#33407A] text-sm font-medium cursor-pointer"
        >
          Not now
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onImport();
            } finally {
              setBusy(false);
            }
          }}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          Add to my account
        </button>
      </div>
    </section>
  );
}
