import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudOff,
  DatabaseBackup,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Search,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { BackupModal } from './components/BackupModal.tsx';
import { ClientCard } from './components/ClientCard.tsx';
import { ClientFormModal } from './components/ClientFormModal.tsx';
import { DueFollowUpsBand } from './components/DueFollowUpsBand.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { StatsStrip } from './components/StatsStrip.tsx';
import { LegacyImportBanner } from './components/LegacyImportBanner.tsx';
import { useClients } from './hooks/useClients.ts';
import { useTheme } from './hooks/useTheme.ts';
import {
  dismissLegacyOffer,
  findLegacyClients,
  markLegacyClaimed,
  shouldOfferLegacyImport,
} from './utils/legacyMigration.ts';
import type { Profile } from './types/client.ts';
import {
  Client,
  ClientStatus,
  STATUS_LIST,
  SortOption,
} from './types/client.ts';
import { digitsOnly } from './utils/clientUtils.ts';

type StatusFilter = 'all' | ClientStatus;

interface WorkspaceProps {
  userId: string;
  profile: Profile | null;
  onSignOut: () => Promise<void>;
}

export default function Workspace({ userId, profile, onSignOut }: WorkspaceProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    clients,
    status: loadStatus,
    pending,
    syncError,
    reload,
    upsert,
    upsertMany,
    importNow,
    changeStatus,
    remove,
    flushNow,
    clearLocal,
  } = useClients(userId);
  const [signingOut, setSigningOut] = useState(false);
  const [legacy, setLegacy] = useState<Client[]>([]);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('followup');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Offer clients saved in this browser before accounts existed (once, to the first user).
  useEffect(() => {
    if (loadStatus !== 'ready' || !shouldOfferLegacyImport(userId)) return;
    setLegacy(findLegacyClients());
  }, [loadStatus, userId]);

  // The person confirmed in the banner. Local copies are only read, never deleted or changed,
  // and the banner stays until the server has actually accepted the records.
  const handleImportLegacy = async () => {
    const count = legacy.length;
    try {
      await importNow(legacy);
      markLegacyClaimed(userId);
      setLegacy([]);
      showToast(`Imported ${count} client${count === 1 ? '' : 's'} to your account. Your original copy on this device is untouched.`);
    } catch (err) {
      showToast(
        `Import failed, nothing was lost. ${err instanceof Error ? err.message : 'Please try again.'}`
      );
    }
  };

  const handleDismissLegacy = () => {
    dismissLegacyOffer(userId);
    setLegacy([]);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    const left = await flushNow();
    if (left > 0) {
      const ok = window.confirm(
        `${left} recent change${left === 1 ? ' has' : 's have'} not been saved to the server yet. Logging out now will lose ${left === 1 ? 'it' : 'them'}. Log out anyway?`
      );
      if (!ok) {
        setSigningOut(false);
        return;
      }
    }
    clearLocal();
    await onSignOut();
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, message.length > 60 ? 6000 : 2600);
  };

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: clients.length,
      lead: 0,
      contacted: 0,
      proposal: 0,
      active: 0,
      lost: 0,
    };
    for (const c of clients) {
      if (counts[c.status] !== undefined) {
        counts[c.status] += 1;
      }
    }
    return counts;
  }, [clients]);

  const visibleClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = digitsOnly(query);

    const filtered = clients.filter((c) => {
      if (filter !== 'all' && c.status !== filter) return false;
      if (!q) return true;
      const haystack = [
        c.name,
        c.company,
        c.service,
        c.instagram,
        c.notes,
        c.phone,
        c.discussed,
        c.nextStep,
        c.agenda,
      ]
        .join(' ')
        .toLowerCase();
      return (
        haystack.includes(q) ||
        (qDigits.length > 2 && digitsOnly(c.phone).includes(qDigits))
      );
    });

    const sorted = [...filtered];
    if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'recent') {
      sorted.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } else {
      sorted.sort((a, b) => {
        const ka =
          (a.status === 'lost' ? '1' : '0') +
          (a.followUp || '9999-99-99') +
          (a.followUpTime || '');
        const kb =
          (b.status === 'lost' ? '1' : '0') +
          (b.followUp || '9999-99-99') +
          (b.followUpTime || '');
        if (ka < kb) return -1;
        if (ka > kb) return 1;
        return a.name.localeCompare(b.name);
      });
    }
    return sorted;
  }, [clients, filter, query, sortBy]);

  const handleOpenAdd = () => {
    setEditingClient(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (client: Client) => {
    setEditingClient(client);
    setIsFormOpen(true);
  };

  const handleSaveClient = (record: Client, isEdit: boolean) => {
    upsert(record);
    setIsFormOpen(false);
    setEditingClient(null);
    showToast(isEdit ? 'Client updated' : 'Client added');
  };

  const handleStatusChange = (id: string, status: ClientStatus) => {
    changeStatus(id, status);
  };

  const handleConfirmDelete = (id: string) => {
    remove(id);
    setConfirmDeleteId(null);
    showToast('Client deleted');
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      showToast('Number copied');
      return;
    } catch {
      // Fallback
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = phone;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(copied ? 'Number copied' : 'Select the number to copy it');
    } catch {
      showToast('Select the number to copy it');
    }
  };

  const handleImportClients = (imported: Client[]) => {
    upsertMany(imported);
    showToast(`Imported ${imported.length} client${imported.length === 1 ? '' : 's'}`);
  };

  const filterOptions: Array<{ value: StatusFilter; label: string }> = [
    { value: 'all', label: 'All' },
    ...STATUS_LIST,
  ];

  return (
    <div className="min-h-dvh bg-[#F3F5F9] dark:bg-[#0D1117] text-[#11161E] dark:text-[#E8ECF3] px-4 sm:px-6 pt-5 pb-24 sm:pb-14">
      <div className="max-w-[1120px] mx-auto flex flex-col gap-5">
        {/* Header */}
        <header className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-display text-[1.75rem] sm:text-[2rem] font-bold leading-tight tracking-tight text-balance">
              Clientbook
            </h1>
            <p className="mt-1 text-sm sm:text-[15px] text-[#566173] dark:text-[#9AA3B3]">
              Your clients, follow-ups and one-tap contact in one place.
            </p>
            {profile && (profile.fullName || profile.email) && (
              <p className="mt-1 text-xs text-[#566173] dark:text-[#9AA3B3]">
                Signed in as <span className="font-medium">{profile.fullName || profile.email}</span>
                {profile.place ? ` · ${profile.place}` : ''}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <PWAInstallButton onInstalledToast={showToast} />

            <button
              type="button"
              onClick={() => setIsBackupOpen(true)}
              aria-label="Backup and transfer clients"
              title="Backup & transfer"
              className="w-[42px] h-[42px] inline-grid place-items-center rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] text-[#11161E] dark:text-[#E8ECF3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition-colors cursor-pointer"
            >
              <DatabaseBackup className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="w-[42px] h-[42px] inline-grid place-items-center rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] text-[#11161E] dark:text-[#E8ECF3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              aria-label="Your profile"
              title="Your profile"
              className="w-[42px] h-[42px] inline-grid place-items-center rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] text-[#11161E] dark:text-[#E8ECF3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition-colors cursor-pointer"
            >
              <UserRound className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Log out"
              title="Log out"
              className="w-[42px] h-[42px] inline-grid place-items-center rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] text-[#11161E] dark:text-[#E8ECF3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition-colors cursor-pointer disabled:opacity-60"
            >
              {signingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="hidden sm:inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] font-semibold text-sm hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add client</span>
            </button>
          </div>
        </header>

        {legacy.length > 0 && (
          <LegacyImportBanner count={legacy.length} onImport={handleImportLegacy} onDismiss={handleDismissLegacy} />
        )}

        {(syncError || pending > 0) && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F2C879] dark:border-[#5B4515] bg-[#FFF6E0] dark:bg-[#2A2210] px-4 py-2.5 text-sm"
          >
            <CloudOff className="w-4 h-4 shrink-0" />
            <span className="flex-1 min-w-[200px]">
              {pending > 0
                ? `${pending} change${pending === 1 ? '' : 's'} waiting to be saved.`
                : 'Could not reach the server.'}{' '}
              They stay on this device and sync automatically.
            </span>
            <button type="button" onClick={() => void reload()} className="min-h-[36px] px-3 rounded-lg border border-[#F2C879] dark:border-[#5B4515] font-medium cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {/* Due follow-ups */}
        <DueFollowUpsBand clients={clients} onEditClient={handleOpenEdit} />

        {/* Summary KPI strip */}
        <StatsStrip clients={clients} />

        {/* Search, Sort & Filter Toolbar */}
        <section aria-label="Find clients" className="flex flex-col gap-3">
          <div className="flex gap-2.5 flex-wrap">
            <label className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-[#566173] dark:text-[#9AA3B3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, company, number or Instagram"
                autoComplete="off"
                className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#161B23] border border-[#D8DEE8] dark:border-[#2A313D] text-base text-[#11161E] dark:text-[#E8ECF3] placeholder:text-[#566173] dark:placeholder:text-[#9AA3B3] focus-visible:outline-2 focus-visible:outline-[#2A45CF] dark:focus-visible:outline-[#8FA2FF]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="w-8 h-8 grid place-items-center rounded-lg text-[#566173] dark:text-[#9AA3B3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </label>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort clients"
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white dark:bg-[#161B23] border border-[#D8DEE8] dark:border-[#2A313D] text-base sm:text-sm text-[#11161E] dark:text-[#E8ECF3] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2A45CF] dark:focus-visible:outline-[#8FA2FF]"
            >
              <option value="followup">Next follow-up first</option>
              <option value="recent">Recently updated</option>
              <option value="name">Name A to Z</option>
            </select>
          </div>

          <div
            role="group"
            aria-label="Filter by status"
            className="flex items-center gap-2 flex-wrap"
          >
            {filterOptions.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(opt.value)}
                  className={`inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#E1E7FB] dark:bg-[#232C52] border-transparent text-[#2A45CF] dark:text-[#AEBCFF]'
                      : 'bg-white dark:bg-[#161B23] border-[#D8DEE8] dark:border-[#2A313D] text-[#11161E] dark:text-[#E8ECF3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`tabular-nums text-xs ${
                      active
                        ? 'text-inherit'
                        : 'text-[#566173] dark:text-[#9AA3B3]'
                    }`}
                  >
                    {statusCounts[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Client Cards Grid */}
        <main
          aria-live="polite"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start"
        >
          {loadStatus === 'loading' ? (
            <div className="col-span-full grid place-items-center py-14 text-[#566173] dark:text-[#9AA3B3]">
              <Loader2 className="w-6 h-6 animate-spin" aria-label="Loading your clients" />
            </div>
          ) : loadStatus === 'error' ? (
            <div className="col-span-full border border-dashed border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] rounded-2xl px-5 py-10 text-center flex flex-col items-center gap-3">
              <h2 className="font-display text-xl font-bold">Could not load your clients</h2>
              <p className="text-sm text-[#566173] dark:text-[#9AA3B3]">Check your connection and try again.</p>
              <button type="button" onClick={() => void reload()} className="min-h-[44px] px-5 rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] text-sm font-medium cursor-pointer">Try again</button>
            </div>
          ) : clients.length === 0 ? (
            <div className="col-span-full border border-dashed border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] rounded-2xl px-5 py-10 text-center flex flex-col items-center gap-3">
              <h2 className="font-display text-xl font-bold text-[#11161E] dark:text-[#E8ECF3]">
                No clients yet
              </h2>
              <p className="text-sm text-[#566173] dark:text-[#9AA3B3] max-w-[46ch]">
                Add your first client with their phone number and Instagram handle. Each card then gets one-tap Call, WhatsApp and Instagram buttons.
              </p>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] font-semibold text-sm hover:brightness-110 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add your first client</span>
              </button>
            </div>
          ) : visibleClients.length === 0 ? (
            <div className="col-span-full border border-dashed border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] rounded-2xl px-5 py-10 text-center flex flex-col items-center gap-3">
              <h2 className="font-display text-xl font-bold text-[#11161E] dark:text-[#E8ECF3]">
                No matches
              </h2>
              <p className="text-sm text-[#566173] dark:text-[#9AA3B3] max-w-[46ch]">
                No client fits this search and filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] text-[#11161E] dark:text-[#E8ECF3] font-medium text-sm hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] transition cursor-pointer"
              >
                Clear search and filter
              </button>
            </div>
          ) : (
            visibleClients.map((client) => (
              <ClientCard
                key={client.id}
                client={client}
                isConfirmingDelete={confirmDeleteId === client.id}
                onStatusChange={handleStatusChange}
                onCopyPhone={handleCopyPhone}
                onEdit={handleOpenEdit}
                onRequestDelete={(id) => setConfirmDeleteId(id)}
                onConfirmDelete={handleConfirmDelete}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            ))
          )}
        </main>
      </div>

      {/* Mobile thumb-zone Add Client FAB */}
      {!isFormOpen && (
        <button
          type="button"
          onClick={handleOpenAdd}
          aria-label="Add client"
          className="sm:hidden fixed right-4 bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-30 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-2xl bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] font-semibold text-sm shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Add client</span>
        </button>
      )}

      {/* Offline indicator */}
      <OfflineIndicator />

      {/* Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[calc(20px+env(safe-area-inset-bottom,0px))] z-50 bg-[#11161E] dark:bg-[#E8ECF3] text-[#F3F5F9] dark:text-[#0D1117] px-4 py-2.5 rounded-xl text-sm font-medium shadow-lg max-w-[calc(100%-32px)]"
        >
          {toastMsg}
        </div>
      )}

      {/* Modals */}
      <ClientFormModal
        isOpen={isFormOpen}
        editingClient={editingClient}
        onClose={() => {
          setIsFormOpen(false);
          setEditingClient(null);
        }}
        onSave={handleSaveClient}
      />

      <BackupModal
        isOpen={isBackupOpen}
        clients={clients}
        onClose={() => setIsBackupOpen(false)}
        onImportClients={handleImportClients}
      />

      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </div>
  );
}
