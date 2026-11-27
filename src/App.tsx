import { Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { useAuth } from './context/AuthContext.tsx';
import Workspace from './Workspace.tsx';

/**
 * Auth gate. The client list is only rendered for a signed-in user; everything else
 * (including a stale or expired session) shows the register / log in screen.
 * While a password reset is in progress (`recovering`) the auth screens stay up even though
 * Supabase has briefly signed the person in, so the dashboard never opens mid-reset.
 * `key={user.id}` remounts the workspace when the account changes so no state can
 * ever carry over from one user to another.
 */
export default function App() {
  const { loading, user, profile, recovering, signOut } = useAuth();

  if (loading) {
    return (
      <div className="min-h-dvh grid place-items-center bg-[#F3F5F9] dark:bg-[#0D1117] text-[#566173] dark:text-[#9AA3B3]">
        <Loader2 className="w-6 h-6 animate-spin" aria-label="Loading" />
      </div>
    );
  }

  if (!user || recovering) {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
      </>
    );
  }

  return <Workspace key={user.id} userId={user.id} profile={profile} onSignOut={signOut} />;
}
