import { createClient } from '@/lib/supabase/server';
import { redirect, notFound } from 'next/navigation';
import GroupView from '@/components/group/GroupView';

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: groupId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect('/auth/start');

  // Fetch group details
  const { data: group, error: groupError } = await supabase
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .single();

  if (groupError || !group) notFound();

  // Fetch members
  const { data: members, error: membersError } = await supabase
    .from('group_members')
    .select(`
      *,
      users!group_members_user_id_fkey (
        id,
        display_name,
        email,
        avatar_url,
        upi_id
      )
    `)
    .eq('group_id', groupId)
    .order('role', { ascending: true });

  if (membersError) {
    console.error('Error fetching members:', membersError);
  }

  // Check if current user is an approved member
  const currentUserMember = members?.find(m => m.user_id === user.id);
  if (!currentUserMember || currentUserMember.status !== 'approved') {
    redirect('/dashboard'); // Deny access to pending users
  }

  // Fetch regular expenses (ignore scheduled ones from the P2P ledger)
  const expensesQuery = supabase
    .from('expenses')
    .select(`
      id,
      description,
      total_amount,
      currency,
      split_type,
      date,
      receipt_url,
      created_by,
      created_at,
      recurring_expense_id,
      cycle_date,
      labels,
      expense_payers (
        id, member_id, amount_paid
      ),
      expense_splits (
        id, member_id, amount_owed, percentage, shares
      )
    `)
    .eq('group_id', groupId)
    .eq('is_deleted', false)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  // Fetch settlements
  const settlementsQuery = supabase
    .from('settlements')
    .select('*')
    .eq('group_id', groupId)
    .order('settled_at', { ascending: false });

  // Fetch recurring/scheduled expenses and their payments
  const billsQuery = supabase
    .from('recurring_expenses')
    .select(`
      id,
      name,
      amount,
      cycle,
      start_date,
      end_date,
      split_type,
      is_active,
      recurring_expense_splits (
        id,
        member_id,
        amount_owed,
        percentage,
        shares
      )
    `)
    .eq('group_id', groupId)
    .eq('is_active', true);

  const activityQuery = supabase.from('audit_logs')
    .select('id,action,created_at,entity_type')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(5);

  // These reads are independent, but none can start until membership is approved.
  const [
    { data: expenses, error: expenseError },
    { data: settlements, error: settlementError },
    { data: recurringExpenses, error: billError },
    { data: activity, error: activityError },
  ] = await Promise.all([expensesQuery, settlementsQuery, billsQuery, activityQuery]);

  // Do not render zero balances when part of the ledger failed to load.
  if (expenseError || settlementError) throw expenseError ?? settlementError;
  const currentMember = currentUserMember;

  return (
    <GroupView
      key={groupId}
      group={group}
      members={(members || []).map(m => ({
        ...m,
        roster_name: m.ghost_name || m.users?.display_name || m.users?.email?.split('@')[0] || 'Guest',
        payment_upi: m.roster_upi ?? m.users?.upi_id ?? '',
      }))}
      expenses={expenses || []}
      recurringExpenses={recurringExpenses || []}
      billsUnavailable={!!billError}
      activity={activityError ? null : activity ?? []}
      settlements={settlements || []}
      currentUserId={user.id}
      currentMemberId={currentMember.id}
      currentRole={currentMember.role}
    />
  );
}
