import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface Props {
  onInstalledToast?: (message: string) => void;
}

export function PWAInstallButton({ onInstalledToast }: Props) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      onInstalledToast?.('Clientbook installed');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [onInstalledToast]);

  if (!deferred) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        await deferred.prompt();
        await deferred.userChoice.catch(() => undefined);
        setDeferred(null);
      }}
      aria-label="Install Clientbook"
      title="Install app"
      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] text-sm font-medium hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition-colors cursor-pointer"
    >
      <Download className="w-4 h-4" />
      <span className="hidden sm:inline">Install</span>
    </button>
  );
}
