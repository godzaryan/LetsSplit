import { ArrowUpRight, History } from 'lucide-react';
import { CalendarIcon } from '../ui/Icons';
import { money } from '@/lib/display';

type Expense = {
  description: string; date: string; total_amount: number; labels: string[] | null;
  recurring_expense_id: string | null; cycle_date: string | null;
};
type Bill = { id: string; name: string; amount: number; cycle: string; start_date: string; end_date?: string };
export type Activity = { id: string; action: string; created_at: string; entity_type: string };

function activityLabel(entity: string, action: string) {
  const what: Record<string,string> = {expense: 'Expense', scheduled_expense: 'Bill', group_settings: 'Group settings', settlement: 'Settlement'};
  const verb: Record<string,string> = {created:'added', insert:'added', updated:'updated', update:'updated', deleted:'removed', delete:'removed'};
  return (what[entity] ?? 'Group') + ' ' + (verb[action.toLowerCase()] ?? 'updated');
}

export default function GroupInsights({ expenses, bills, activity, symbol, onBills, onActivity }: {
  expenses: Expense[]; bills: Bill[] | null; activity: Activity[] | null; symbol: string;
  onBills: () => void; onActivity: () => void;
}) {
  const today = new Date();
  const month = today.toISOString().slice(0, 7);
  const lastMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const sum = (rows: Expense[]) => rows.reduce((total, row) => total + Number(row.total_amount), 0);
  const current = expenses.filter(e => e.date.startsWith(month));
  const total = sum(current);
  const previous = sum(expenses.filter(e => e.date.startsWith(lastMonth)));
  const largest = current.toSorted((a, b) => b.total_amount - a.total_amount)[0];
  const labels = new Map<string,number>();
  for (const e of current) {
    const buckets = e.labels?.length ? e.labels : ['Uncategorized'];
    for (const label of buckets) labels.set(label, (labels.get(label) ?? 0) + Number(e.total_amount) / buckets.length);
  }
  const upcoming = bills?.flatMap(bill => {
    const start = bill.start_date.slice(0, 7);
    if (start > month || (bill.end_date && bill.end_date.slice(0, 7) < month)
      || (bill.cycle === 'yearly' && start.slice(5) !== month.slice(5)) || (bill.cycle === 'one-time' && start !== month)) return [];
    const paid = expenses.filter(e => e.recurring_expense_id === bill.id && (bill.cycle === 'one-time' || e.cycle_date === month + '-01'));
    const remaining = Number(bill.amount) - sum(paid);
    if (remaining <= 0 && paid.length) return [];
    return [{ ...bill, remaining }];
  });

  return <div className="insights">
    <section className="card">
      <h2>Spending this month</h2>
      <div className="breakdown">
        <h3>{money(symbol, total)}</h3>
        <small>{money(symbol, previous)} last month{previous > 0 && ` (${total > previous ? '+' : ''}${((total - previous) / previous * 100).toFixed(1)}%)`}</small>
        {Array.from(labels).sort((a,b) => b[1] - a[1]).slice(0, 5).map(([label, amount]) => <div className="bar" key={label}>
          <div className="between"><span>{label}</span><strong>{money(symbol,amount)}</strong></div>
          <div><span style={{width: `${total > 0 ? amount / total * 100 : 0}%`}} /></div>
        </div>)}
        {largest && <p>Largest expense · {largest.description} · {money(symbol, Number(largest.total_amount))}</p>}
      </div>
    </section>
    <section className="card">
      <h2><button className="between" onClick={onBills}>Bills remaining<ArrowUpRight size={18} /></button></h2>
      {!upcoming ? <p>Couldn’t load bills.</p> : !upcoming.length && <p>No bills left for this month.</p>}
      {upcoming?.map(b => <div className="overview-line" key={b.id}>
        <CalendarIcon size={20} /><div>{b.name}</div>
        <strong>{b.remaining > 0 ? money(symbol,b.remaining) : 'Variable'}</strong>
      </div>)}
    </section>
    <section className="card">
      <h2><button className="between" onClick={onActivity}>Recent activity<ArrowUpRight size={18} /></button></h2>
      {!activity ? <p>Couldn’t load activity.</p> : !activity.length && <p>Group changes will appear here.</p>}
      {activity?.map(log => <div key={log.id} className="overview-line">
        <History size={18} /><div>{activityLabel(log.entity_type, log.action)}</div>
        <small>{new Date(log.created_at).toLocaleDateString('en-GB',{month:'short',day:'numeric',timeZone:'UTC'})}</small>
      </div>)}
    </section>
  </div>;
}
