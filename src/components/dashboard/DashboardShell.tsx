'use client';

import dynamic from 'next/dynamic';
import { createClient } from '@/lib/supabase/client';
import { usePathname } from 'next/navigation';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import Link from '@/components/ui/ProgressLink';
import { createContext, useContext, useState, useEffect } from 'react';
import { Wordmark, DialogLoader } from '../ui/Brand';
import { WalletIcon } from '../ui/Icons';
import { ChevronRight, KeyRound, Plus, LogIn, UserRound } from 'lucide-react';
import Sheet from '../ui/Sheet';
import { Face } from '../ui/Faces';

const GroupOnboardingWizard = dynamic(() => import('./GroupOnboardingWizard'), { loading: DialogLoader });
const JoinGroupModal = dynamic(() => import('./JoinGroupModal'), { loading: DialogLoader });
const UpiPromptModal = dynamic(() => import('./UpiPromptModal'), { loading: DialogLoader });

interface Group {
  id: string;
  name: string;
  icon_url: string | null;
  currency: string;
  role: string;
  status: string;
  memberId: string;
}

interface User {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  upi_id?: string | null;
}

export default function DashboardShell({
  user,
  groups,
  children,
}: {
  user: User;
  groups: Group[];
  children: React.ReactNode;
}) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showUpiPrompt, setShowUpiPrompt] = useState(false);
  const pathname = usePathname();

  const router = useProgressRouter();
  useEffect(() => {
    try { localStorage.setItem('letssplit.session-seen', '1'); } catch { /* Storage unavailable */ }
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') window.location.replace('/auth/recover');
      if (session && user?.id && session.user.id !== user.id) window.location.reload();
    });
    const revalidate = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener('pageshow', revalidate);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener('pageshow', revalidate);
    };
  }, [user?.id]);

  const pending = groups.filter(g => g.status === 'pending');
  const create = () => setShowCreateModal(true);
  const join = () => setShowJoinModal(true);
  const profile = () => setShowUserMenu(true);

  return <Workspace.Provider value={{ groups, create, join, profile }}>
    {pathname === '/dashboard' && <div className="workspace">
      <header className="between">
        <Brand />
        <button className="profile-pill" onClick={profile} aria-label="Profile and recovery">
          <UserRound size={18} /><span>{user?.display_name || 'Profile'}</span>
        </button>
      </header>
      {groups.some(g => g.status === 'approved') ? <div className="home-title between">
        <h1>My groups</h1>
        <div className="row">
          <button className="btn-secondary" onClick={join}><LogIn size={17} />Join group</button>
          <button className="btn-primary" onClick={create}><Plus size={18} />New group</button>
        </div>
      </div> : <div className="welcome card">
        <div className="welcome-faces">{[0,1,2,3].map(i => <Face key={i} index={i} large />)}</div>
        <h1>Let’s split the bill</h1>
        <p>Start a group for your home, a trip or a night out. Already have a code?</p>
        <div className="row">
          <button className="btn-primary" onClick={create}><Plus size={18} />New group</button>
          <button className="btn-secondary" onClick={join}><LogIn size={17} />Join group</button>
        </div>
      </div>}
      {pending.map(g => <p className="card pending" key={g.id}>{g.name} · Waiting for approval</p>)}
    </div>}
    {children}
    {showCreateModal && <GroupOnboardingWizard onClose={() => setShowCreateModal(false)} />}
    {showJoinModal && <JoinGroupModal onClose={() => setShowJoinModal(false)} />}
    {showUserMenu && <Sheet title="My workspace" onClose={() => setShowUserMenu(false)}>
      <div className="stack">
        <div><h3>{user?.display_name}</h3><small>{user?.email}</small></div>
        <div className="menu">
          <Link href="/auth/recover" onClick={() => setShowUserMenu(false)}><KeyRound size={19} />Recovery & device access<ChevronRight size={16} /></Link>
          {user?.id && <button onClick={() => { setShowUserMenu(false); setShowUpiPrompt(true); }}><WalletIcon size={19} />{user.upi_id || 'Add UPI ID'}<ChevronRight size={16} /></button>}
        </div>
        <p>Group members can have their own payment details. Check the recipient before sending money.</p>
      </div>
    </Sheet>}
    {showUpiPrompt && user?.id && <UpiPromptModal userId={user.id} initialValue={user.upi_id || ''} onComplete={() => {
      setShowUpiPrompt(false); router.refresh();
    }} />}
  </Workspace.Provider>;
}

const Workspace = createContext<{groups: Group[]; create: () => void; join: () => void; profile: () => void} | null>(null);
export function useWorkspace() {
  const workspace = useContext(Workspace);
  if (!workspace) throw new Error('Workspace unavailable');
  return workspace;
}

export function Brand() {
  return <Link className="brand" href="/dashboard" aria-label="LetsSplit · My groups">
    <Wordmark />
  </Link>;
}
