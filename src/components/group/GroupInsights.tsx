import { money } from '@/lib/display';
import { monthKey, type BillPayment } from '@/lib/bills';

type Expense = BillPayment & { description: string };

export default function GroupInsights({ expenses, symbol }: { expenses: Expense[]; symbol: string }) {
  const today = new Date();
  const month = monthKey(today);
  const lastMonth = monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1));
  const sum = (rows: Expense[]) => rows.reduce((total, row) => total + Number(row.total_amount), 0);
  const current = expenses.filter(e => e.date.startsWith(month));
  const total = sum(current);
  const previous = sum(expenses.filter(e => e.date.startsWith(lastMonth)));
  const largest = current.toSorted((a, b) => b.total_amount - a.total_amount)[0];
  const labels = new Map<string,number>();
  for (const e of current) {
    const buckets = e.recurring_expense_id ? ['Bills'] : e.labels?.length ? e.labels : ['Uncategorized'];
    for (const label of buckets) labels.set(label, (labels.get(label) ?? 0) + Number(e.total_amount) / buckets.length);
  }

  return <section className="card insights">
    <div className="breakdown">
      <h2>Spending this month</h2>
      <h3>{money(symbol, total)}</h3>
      <small>{money(symbol, previous)} last month{previous > 0 && ` (${total > previous ? '+' : ''}${((total - previous) / previous * 100).toFixed(1)}%)`}</small>
      {largest && <p>Largest expense · {largest.description} · {money(symbol, Number(largest.total_amount))}</p>}
    </div>
    {labels.size > 0 && <div className="spending-labels">
      {Array.from(labels).sort((a,b) => b[1] - a[1]).slice(0, 5).map(([label, amount]) => <div className="bar" key={label}>
        <div className="between"><span>{label}</span><strong>{money(symbol,amount)}</strong></div>
        <div><span style={{width: `${total > 0 ? amount / total * 100 : 0}%`}} /></div>
      </div>)}
    </div>}
  </section>;
}
