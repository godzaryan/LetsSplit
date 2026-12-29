import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard/DashboardShell';

export { privatePage as metadata } from '@/lib/seo';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth/start');
  }

  const [{ data: memberships }, { data: profile }] = await Promise.all([
    supabase.from('group_members')
      .select('id,group_id,role,status,groups(id,name,icon_url,currency)')
      .eq('user_id', user.id).eq('is_ghost', false),
    supabase.from('users').select('id,display_name,email,avatar_url,upi_id,updated_at').eq('id', user.id).single(),
  ]);

  const groups = memberships?.map((m: any) => ({
    id: m.group_id,
    name: m.groups?.name || 'Pending group',
    icon_url: m.groups?.icon_url,
    currency: m.groups?.currency,
    role: m.role,
    status: m.status,
    memberId: m.id,
  })) || [];

  return (
    <DashboardShell key={user.id} user={profile} groups={groups}>
      {children}
    </DashboardShell>
  );
}
