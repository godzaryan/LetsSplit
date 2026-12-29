'use client';

import dynamic from 'next/dynamic';
import Link from '@/components/ui/ProgressLink';
import { createClient } from '@/lib/supabase/client';
import { usePathname } from 'next/navigation';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import { createContext, useContext, useState, useEffect } from 'react';
import { Wordmark, DialogLoader } from '../ui/Brand';
import { ChevronDown, Plus, LogIn } from 'lucide-react';
import type { Profile } from './ProfileSheet';
import { Face, ProfileAvatar } from '../ui/Faces';

const GroupOnboardingWizard = dynamic(() => import('./GroupOnboardingWizard'), { loading: DialogLoader });
const JoinGroupModal = dynamic(() => import('./JoinGroupModal'), { loading: DialogLoader });
const ProfileSheet = dynamic(() => import('./ProfileSheet'), { loading: DialogLoader });

interface Group {
  id: string;
  name: string;
  icon_url: string | null;
  currency: string;
  role: string;
  status: string;
  memberId: string;
}

export default function DashboardShell({
  user,
  groups,
  children,
}: {
  user: Profile | null;
  groups: Group[];
  children: React.ReactNode;
}) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [notice, setNotice] = useState(false);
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

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(false), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const pending = groups.filter(g => g.status === 'pending');
  const create = () => setShowCreateModal(true);
  const join = () => setShowJoinModal(true);
  const profile = () => { setNotice(false); setShowProfile(true); };

  return <Workspace.Provider value={{ groups, create, join, profile, user }}>
    {pathname === '/dashboard' && <div className="workspace">
      <header className="between">
        <Brand />
        <ProfileButton />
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
    {showProfile && <ProfileSheet user={user} onClose={() => setShowProfile(false)} onSaved={() => {
      setShowProfile(false);
      setNotice(true);
      router.refresh();
    }} />}
    {notice && <div className="profile-notice" role="status">Profile saved</div>}
  </Workspace.Provider>;
}

const Workspace = createContext<{user: Profile | null; groups: Group[]; create: () => void; join: () => void; profile: () => void} | null>(null);
export function useWorkspace() {
  const workspace = useContext(Workspace);
  if (!workspace) throw new Error('Workspace unavailable');
  return workspace;
}

export function ProfileButton({ compact = false }: { compact?: boolean }) {
  const { profile, user } = useWorkspace();
  const name = user?.display_name?.trim() || 'Profile';
  return <button type="button" className={compact ? 'profile-pill compact-profile' : 'profile-pill'}
    onClick={profile} aria-label="My profile" title="My profile" aria-haspopup="dialog">
    <ProfileAvatar name={name} url={user?.avatar_url} />
    {!compact && <><span>{name}</span><ChevronDown size={15} /></>}
  </button>;
}

export function Brand() {
  return <Link className="brand" href="/dashboard" aria-label="LetsSplit · My groups">
    <Wordmark />
  </Link>;
}
