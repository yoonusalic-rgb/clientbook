import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (online) return null;
  return (
    <div
      role="status"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#11161E] dark:bg-[#E8ECF3] text-[#F3F5F9] dark:text-[#0D1117] text-sm font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4" />
      <span>Offline. Changes will sync when you reconnect.</span>
    </div>
  );
}
