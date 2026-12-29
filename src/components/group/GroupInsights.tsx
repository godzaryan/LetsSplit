import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { money } from '@/lib/display';
import { cents, monthKey } from '@/lib/bills';
import { monthlySpending, type SpendingEntry } from '@/lib/spending';
import { Face } from '../ui/Faces';

type Person = { id: string; roster_state: string; faceIndex: number; faceKey: string };

interface GroupInsightsProps {
  expenses: SpendingEntry[];
  symbol: string;
  members: Person[];
  currentMemberId: string;
  getMemberName: (id: string) => string;
}

function SharePortrait({ member, percent }: { member: Person; percent: number }) {
  return <span className="share-portrait" aria-hidden="true">
    <Face index={member.faceIndex} storageKey={member.faceKey} />
    <svg viewBox="0 0 48 48" fill="none" strokeWidth="3">
      <circle cx="24" cy="24" r="22" stroke="var(--bg-hover)" />
      {percent > 0 && <circle cx="24" cy="24" r="22" pathLength="100"
        stroke="var(--accent-primary)" strokeLinecap="round" transform="rotate(-90 24 24)"
        strokeDasharray={`${Math.min(100, percent)} 100`} />}
    </svg>
  </span>;
}

export default function GroupInsights({ expenses, symbol, members, currentMemberId, getMemberName }: GroupInsightsProps) {
  const thisMonth = monthKey(new Date());
  const [selection, setSelection] = useState<string | null>(null);
  const month = selection ?? thisMonth;
  const date = new Date(month + '-01T12:00:00');
  const adjacent = (step: number) => new Date(date.getFullYear(), date.getMonth() + step, 1);
  const lastMonth = monthKey(adjacent(-1));
  const nextMonth = monthKey(adjacent(1));
  const format = (value: number) => money(symbol, cents(value));
  const { entries, total, people } = monthlySpending(members, expenses, month);
  const wideAmounts = people.some(({ paid, share }) => format(paid).length > 9 || format(share).length > 9);
  const previous = expenses.filter(e => e.date.startsWith(lastMonth))
    .reduce((sum, row) => sum + Number(row.total_amount), 0);
  const largest = entries.toSorted((a, b) => b.total_amount - a.total_amount)[0];
  const labels = new Map<string, number>();
  for (const e of entries) {
    const buckets = e.recurring_expense_id ? ['Bills'] : e.labels?.length ? e.labels : ['Uncategorized'];
    for (const label of buckets) labels.set(label, (labels.get(label) ?? 0) + Number(e.total_amount) / buckets.length);
  }

  return <section className="card insights" aria-label="Monthly spending">
    <div className="between spending-heading">
      <h2>Monthly spending</h2>
      <div className="row spending-month">
        <button type="button" className="round" aria-label="Previous spending month" onClick={() => setSelection(lastMonth)}
          disabled={month <= thisMonth && !expenses.some(e => e.date.slice(0, 7) < month)}><ChevronLeft size={17} /></button>
        <strong aria-live="polite">{date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</strong>
        <button type="button" className="round" aria-label="Next spending month" onClick={() => setSelection(nextMonth)}
          disabled={month >= thisMonth && !expenses.some(e => e.date.slice(0, 7) > month)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div className="breakdown">
      <div className="between">
        <h3>{format(total)}</h3>
        {month !== thisMonth && <button type="button" className="text-link" onClick={() => setSelection(null)}>This month</button>}
      </div>
      <small>{format(previous)} in {adjacent(-1).toLocaleDateString('en-US', { month: 'long' })}
        {previous > 0 && ` (${total > previous ? '+' : ''}${((total - previous) / previous * 100).toFixed(1)}%)`}</small>
    </div>

    {people.length > 0 && <div className="spending-people" data-wide={wideAmounts} key={month}>
      <div className="spending-row spending-head"><h3>By person</h3><span>Paid</span><span>Share</span></div>
      {people.map(({ member, share, paid, bills }) => {
        const percent = total > 0 ? share / total * 100 : 0;
        const portion = percent > 0 && percent < .1 ? '<0.1%' : Math.round(percent * 10) / 10 + '%';
        return <details key={member.id}>
          <summary className="spending-row">
            <span className="spending-person">
              <SharePortrait member={member} percent={percent} />
              <span className="spending-name">
                <strong>{getMemberName(member.id)}</strong>
                <small>{portion}<span className="sr-only"> of group spend</span>
                  {member.id === currentMemberId && <em> · You</em>}{member.roster_state === 'archived' && ' · Archived'}
                </small>
              </span>
            </span>
            <span><span className="sr-only">Paid </span>{format(paid)}</span>
            <strong><span className="sr-only">Share </span>{format(share)}</strong>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <div className="spending-parts">
            <div className="spending-row">
              <span>Expenses</span>
              <span><span className="sr-only">Paid </span>{format(paid - bills.paid)}</span>
              <span><span className="sr-only">Share </span>{format(share - bills.share)}</span>
            </div>
            <div className="spending-row">
              <span>Bills</span>
              <span><span className="sr-only">Paid </span>{format(bills.paid)}</span>
              <span><span className="sr-only">Share </span>{format(bills.share)}</span>
            </div>
          </div>
        </details>;
      })}
    </div>}

    {labels.size > 0 && <div className="spending-labels">
      <h3>By label</h3>
      {Array.from(labels).sort((a,b) => b[1] - a[1]).slice(0, 5).map(([label, amount]) => <div className="bar" key={label}>
        <div className="between"><span>{label}</span><strong>{format(amount)}</strong></div>
        <div><span style={{width: `${total > 0 ? amount / total * 100 : 0}%`}} /></div>
      </div>)}
      {largest && <p>Largest expense · {largest.description} · {format(Number(largest.total_amount))}</p>}
    </div>}
  </section>;
}
