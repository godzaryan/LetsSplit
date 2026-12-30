import { verified } from '@/lib/auth/identity';
import { redirect } from 'next/navigation';
import { ArrowUpRight, Crown, ShieldCheck } from 'lucide-react';
import Link from '@/components/ui/ProgressLink';
import { Face } from '@/components/ui/Faces';
import { PeopleIcon } from '@/components/ui/Icons';
import { createClient } from '@/lib/supabase/server';
import { portraitIndex } from '@/lib/portraits';

type Group = { id: string; name: string; currency: string };
type Membership = { role: string; groups: Group | null };
type Member = { id: string; group_id: string; roster_state: string; users: { avatar_url: string | null } | null };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!verified(user)) redirect('/auth/login');

  const { data, error } = await supabase.from('group_members')
    .select('role,groups(id,name,currency)').eq('user_id', user.id).eq('is_ghost', false).eq('status', 'approved');
  if (error) throw error;
  const groups = ((data ?? []) as unknown as Membership[]).flatMap(({role, groups: group}) =>
    group ? [{ ...group, role }] : []);
  if (!groups.length) return null;

  const { data: members, error: rosterError } = await supabase.from('group_members')
    .select('id,group_id,roster_state,users!group_members_user_id_fkey(avatar_url)')
    .in('group_id', groups.map(g => g.id)).eq('status','approved').neq('roster_state', 'access')
    .order('joined_at').order('id');
  if (rosterError) throw rosterError;
  const roster = (members ?? []) as unknown as Member[];

  return <main className="workspace overview">
    <div className="groups-grid">
      {groups.map(group => {
        const people = roster.filter(m => m.group_id === group.id)
          .map((m, index) => ({...m, index})).filter(m => m.roster_state !== 'archived');
        // Include the newest members when a larger group has more than four portraits.
        const cover = people.length > 4 ? [...people.slice(0, 2), ...people.slice(-2)] : people;
        const RoleIcon = group.role === 'owner' ? Crown : group.role === 'admin' ? ShieldCheck : PeopleIcon;
        return <Link key={group.id} className="group-tile" href={`/dashboard/group/${group.id}`} prefetch={false}>
          <div className="tile-cover">
            <div className="face-stack">
              {cover.map(m => <Face key={m.id} index={portraitIndex(m.users?.avatar_url) ?? m.index}
                storageKey={`${user.id}.${m.id}`} />)}
              {people.length > 4 && <strong>+{people.length - 4}</strong>}
              {!people.length && <span className="empty-cover" aria-hidden="true"><PeopleIcon size={68} /></span>}
            </div>
          </div>
          <div className="tile-caption">
            <div>
              <span className="tile-role"><RoleIcon size={15} />{group.role}</span>
              <h2>{group.name}</h2>
              <p>{people.length ? `${people.length} ${people.length === 1 ? 'member' : 'members'}` : 'Add your first member'}
                <span aria-hidden="true"> · </span>{group.currency}</p>
            </div>
            <span className="tile-open"><span>Open group</span><ArrowUpRight size={21} /></span>
          </div>
        </Link>;
      })}
    </div>
  </main>;
}
