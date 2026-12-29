import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from '@/components/ui/ProgressLink';
import { CalendarIcon } from '@/components/ui/Icons';
import { ArrowUpRight, History } from 'lucide-react';
import { Face } from '@/components/ui/Faces';
import { isTrackingTemplate, money, symbolFor } from '@/lib/display';

type Group = { id: string; name: string; currency: string };
type Expense = {
  id: string; group_id: string; description: string; date: string; total_amount: number;
  labels: string[] | null; recurring_expense_id: string | null; cycle_date: string | null;
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth/start');

  const { data, error } = await supabase.from('group_members')
    .select('groups(id,name,currency)').eq('user_id', user.id).eq('is_ghost', false).eq('status', 'approved');
  if (error) throw error;
  const groups = (data ?? []).flatMap(m => m.groups ?? []) as unknown as Group[];
  if (!groups.length) return null;
  const ids = groups.map(g => g.id);
  const [members, ledger, templates, activity] = await Promise.all([
    supabase.from('group_members').select('id,group_id,roster_state').in('group_id', ids)
      .eq('status','approved').neq('roster_state', 'access').order('joined_at').order('id'),
    supabase.from('expenses').select('id,group_id,total_amount,date,description,labels,recurring_expense_id,cycle_date')
      .in('group_id', ids).eq('is_deleted', false),
    supabase.from('recurring_expenses').select('id,group_id,name,amount,cycle,start_date,end_date')
      .in('group_id', ids).eq('is_active', true),
    supabase.from('audit_logs').select('id,group_id,action,created_at,entity_type').in('group_id', ids)
      .order('created_at', { ascending: false }).limit(5),
  ]);
  if (ledger.error || members.error) throw ledger.error ?? members.error;
  const expenses: Expense[] = ledger.data ?? [];
  const today = new Date();
  const thisMonth = today.toISOString().slice(0, 7);
  const lastMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const upcoming = (templates.data ?? []).flatMap(bill => {
    const start = bill.start_date.slice(0, 7);
    if (isTrackingTemplate(bill.name) || start > thisMonth || (bill.end_date && bill.end_date.slice(0, 7) < thisMonth)
      || (bill.cycle === 'yearly' && start.slice(5) !== thisMonth.slice(5)) || (bill.cycle === 'one-time' && start !== thisMonth)) return [];
    const paid = expenses.filter(e => e.recurring_expense_id === bill.id && (bill.cycle === 'one-time' || e.cycle_date === thisMonth + '-01'));
    const remaining = Number(bill.amount) - sum(paid);
    if (remaining <= 0 && paid.length) return [];
    return [{...bill, remaining}];
  });

  return <main className="workspace overview">
    <div className="groups-grid">
      {groups.map(group => {
        const people = (members.data ?? []).filter(m => m.group_id === group.id)
          .map((m, index) => ({...m, index})).filter(m => m.roster_state !== 'archived');
        const rows = expenses.filter(e => e.group_id === group.id);
        const symbol = symbolFor(group.currency);
        return <Link key={group.id} className="card group-tile" href={`/dashboard/group/${group.id}`}>
          <div className="between">
            <div className="face-stack">
              {people.slice(0, 5).map(m => <Face key={m.id} index={m.index} storageKey={`${user.id}.${m.id}`} />)}
              {people.length > 5 && <strong>+{people.length - 5}</strong>}
              {!people.length && <small>Add your first member</small>}
            </div>
            <span className="round"><ArrowUpRight size={20} /></span>
          </div>
          <h2>{group.name}</h2>
          <small>{people.length} {people.length === 1 ? 'member' : 'members'} · {rows.length} {rows.length === 1 ? 'expense' : 'expenses'}</small>
          <div className="values">
            <div><small>Group spend</small><b>{money(symbol, sum(rows))}</b></div>
            <div><small>This month</small><b>{money(symbol, sum(rows.filter(e => e.date.startsWith(thisMonth))))}</b></div>
          </div>
        </Link>;
      })}
    </div>
    <div className="insights">
      <section className="card">
        <h2>Spending this month</h2>
        {Array.from(new Set(groups.map(g => g.currency))).map(currency => {
          const selected = groups.filter(g => g.currency === currency).map(g => g.id);
          const rows = expenses.filter(e => selected.includes(e.group_id));
          const current = rows.filter(e => e.date.startsWith(thisMonth));
          const total = sum(current);
          const previous = sum(rows.filter(e => e.date.startsWith(lastMonth)));
          const largest = current.toSorted((a, b) => b.total_amount - a.total_amount)[0];
          const labels = new Map<string,number>();
          for (const e of current) {
            const buckets = e.labels?.length ? e.labels : ['Uncategorized'];
            for (const label of buckets) labels.set(label, (labels.get(label) ?? 0) + Number(e.total_amount) / buckets.length);
          }
          const symbol = symbolFor(currency);
          return <div className="breakdown" key={currency}>
            <h3>{money(symbol, total)}</h3>
            <small>{money(symbol, previous)} last month{previous > 0 && ` (${total > previous ? '+' : ''}${((total - previous) / previous * 100).toFixed(1)}%)`}</small>
            {Array.from(labels).sort((a,b) => b[1] - a[1]).slice(0, 5).map(([label, amount]) => <div className="bar" key={label}>
              <div className="between"><span>{label}</span><strong>{money(symbol,amount)}</strong></div>
              <div><span style={{width: `${total > 0 ? amount / total * 100 : 0}%`}} /></div>
            </div>)}
            {largest && <p>Largest expense · {largest.description} · {money(symbol, Number(largest.total_amount))}</p>}
          </div>;
        })}
      </section>
      <section className="card">
        <h2>Bills remaining</h2>
        {templates.error ? <p>Couldn’t load bills.</p> : !upcoming.length && <p>No bills left for this month.</p>}
        {upcoming.map(b => {
          const group = groups.find(g => g.id === b.group_id)!;
          return <Link className="overview-line" key={b.id} href={`/dashboard/group/${group.id}?tab=bills`}>
            <CalendarIcon size={20} /><div>{b.name}<small>{group.name}</small></div>
            <strong>{b.remaining > 0 ? money(symbolFor(group.currency),b.remaining) : 'Variable'}</strong>
          </Link>;
        })}
      </section>
      <section className="card">
        <h2>Recent activity</h2>
        {activity.error ? <p>Couldn’t load activity.</p> : !activity.data.length && <p>Group changes will appear here.</p>}
        {activity.data?.map(log => <Link key={log.id} className="overview-line" href={`/dashboard/group/${log.group_id}?tab=audit`}>
          <History size={20} /><div>{groups.find(g => g.id === log.group_id)?.name}
            <small>{activityLabel(log.entity_type, log.action)} · {new Date(log.created_at).toLocaleDateString('en-GB',{month:'short',day:'numeric'})}</small>
          </div><ArrowUpRight size={16} />
        </Link>)}
      </section>
    </div>
  </main>;
}

function activityLabel(entity: string, action: string) {
  const what: Record<string,string> = {expense: 'Expense', scheduled_expense: 'Bill', group_settings: 'Group settings'};
  const verb: Record<string,string> = {created:'added', insert:'added', updated:'updated', update:'updated', deleted:'removed', delete:'removed'};
  return (what[entity] ?? 'Group') + ' ' + (verb[action.toLowerCase()] ?? 'updated');
}

function sum(rows: Expense[]) {
  return rows.reduce((total, row) => total + Number(row.total_amount), 0);
}
