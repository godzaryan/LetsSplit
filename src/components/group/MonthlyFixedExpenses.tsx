'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, ChevronDown, Plus, Wifi } from 'lucide-react';
import { money } from '@/lib/display';
import { CalendarIcon, HouseIcon, PowerIcon, ReceiptIcon } from '../ui/Icons';
import { activeInMonth, billForMonth, monthKey, cents, type Bill, type BillPayment } from '@/lib/bills';

interface MonthlyFixedExpensesProps {
  recurringExpenses: Bill[];
  expenses: BillPayment[];
  currencySymbol: string;
  currentRole: string;
  getMemberName: (id: string) => string;
  renderPayments: (payments: BillPayment[]) => ReactNode;
  onSettleMonth: (bill: Bill, cycleDateStr: string, paid: number) => void;
}

function readableDate(date: string) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MonthlyFixedExpenses({
  recurringExpenses, expenses, currencySymbol, currentRole, getMemberName, renderPayments, onSettleMonth,
}: MonthlyFixedExpensesProps) {
  const thisMonth = monthKey(new Date());
  const [month, setMonth] = useState(thisMonth);
  const [expanded, setExpanded] = useState<string[]>([]);
  const cycleDateStr = month + '-01';
  const current = new Date(cycleDateStr + 'T12:00:00');
  const monthLabel = current.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const format = (value: number) => money(currencySymbol, value);

  const selectMonth = (next: string) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(next)) return;
    setMonth(next);
    setExpanded([]);
  };

  const stepMonth = (step: number) => {
    const date = new Date(current.getFullYear(), current.getMonth() + step, 1);
    selectMonth(monthKey(date));
  };

  const payments = new Map<string, BillPayment[]>();
  const history = new Set<string>();
  for (const entry of expenses) {
    if (!entry.recurring_expense_id) continue;
    history.add((entry.cycle_date || entry.date).slice(0, 7));
    if (!entry.cycle_date) continue;
    const key = entry.cycle_date.slice(0, 7) + entry.recurring_expense_id;
    const list = payments.get(key) ?? [];
    list.push(entry);
    payments.set(key, list);
  }
  const year = current.getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`;
    const entries = recurringExpenses.filter(bill => activeInMonth(bill, key))
      .map(bill => billForMonth(bill, payments.get(key + bill.id) ?? []));
    const left = entries.filter(item => !item.settled).length;
    const status = !entries.length ? 'empty' : !left ? 'paid'
      : key > thisMonth && entries.every(item => !item.payments.length) ? 'planned' : 'open';
    const label = { empty: history.has(key) ? 'History' : 'No bills', paid: 'Clear', planned: 'Planned', open: `${left} left` }[status];
    const name = new Date(year, i, 1).toLocaleDateString('en-US', { month: 'short' });
    return { key, name, entries, label, status };
  });
  const bills = months[current.getMonth()].entries
    .sort((a, b) => Number(a.settled) - Number(b.settled));
  const unpaid = bills.filter(item => !item.settled);
  const due = cents(unpaid.reduce((sum, item) => sum + item.remaining, 0));
  const variable = unpaid.filter(item => item.target === 0).length;
  // Keep payments for retired or rescheduled bills reachable after removing them from Expenses.
  const otherPayments = expenses.filter(entry => entry.recurring_expense_id &&
    (entry.cycle_date || entry.date).slice(0, 7) === month &&
    !bills.some(item => item.bill.id === entry.recurring_expense_id && entry.cycle_date));
  const totalPaid = bills.reduce((sum, item) => sum + item.paid, 0)
    + otherPayments.reduce((sum, item) => sum + Number(item.total_amount), 0);

  return <div className="bill-list">
    <section className="card bill-overview" aria-label="Bill calendar">
      <div className="between bill-year">
        <h2><CalendarIcon size={22} />{year}</h2>
        <div className="row">
          {month !== thisMonth && <button className="text-link" onClick={() => selectMonth(thisMonth)}>This month</button>}
          <button className="round" aria-label="Previous year" onClick={() => stepMonth(-12)}><ChevronLeft size={18} /></button>
          <button className="round" aria-label="Next year" onClick={() => stepMonth(12)}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="bill-months">
        {months.map(({ key, name, label, status }) => <button key={key} type="button"
          data-state={status} aria-current={key === thisMonth ? 'date' : undefined}
          aria-pressed={key === month} onClick={() => selectMonth(key)}>
          <strong>{name}</strong>
          <span>{status === 'paid' && <Check size={13} />}{label}</span>
        </button>)}
      </div>
    </section>

    <section className="bill-rows" aria-label={monthLabel + ' bills'}>
      <div className="card bill-summary">
        <div className="between bill-calendar">
          <h2 aria-live="polite">{monthLabel}</h2>
          <div className="row">
            <button className="round" aria-label="Previous month" onClick={() => stepMonth(-1)}><ChevronLeft size={18} /></button>
            <button className="round" aria-label="Next month" onClick={() => stepMonth(1)}><ChevronRight size={18} /></button>
          </div>
        </div>
        {bills.length > 0 && <>
          <div className="between bill-total">
            <div><strong>{!unpaid.length ? 'All paid' : due ? `${format(due)} ${month > thisMonth ? 'planned' : 'left'}` : 'Amount pending'}</strong>
              {variable > 0 && <small>{due ? 'Plus ' : ''}{variable} variable {variable === 1 ? 'bill' : 'bills'}</small>}
            </div>
            <div><strong>{format(cents(totalPaid))} paid</strong>
              <small>{bills.length - unpaid.length} of {bills.length} cleared</small>
            </div>
          </div>
          <progress aria-label="Bills paid" value={bills.length - unpaid.length} max={bills.length} />
        </>}
      </div>
      {!bills.length && !otherPayments.length && <div className="card empty-bills">
        <CalendarIcon size={36} />
        <h3>No bills for {monthLabel}</h3>
        <p>{!recurringExpenses.length && currentRole === 'owner'
          ? 'Use Manage bills to add rent, utilities or another shared bill.'
          : 'Pick another month to view scheduled bills.'}</p>
      </div>}
      {bills.map(item => {
        const { bill, payments, paid, target, settled, remaining, extra } = item;
        const open = expanded.includes(bill.id);
        const heading = settled ? 'Paid' : paid ? `${format(paid)} paid` : month > thisMonth ? 'Planned' : 'Unpaid';
        const Icon = settled ? Check : /rent|house/i.test(bill.name) ? HouseIcon :
          /wifi|internet/i.test(bill.name) ? Wifi : /electric|power/i.test(bill.name) ? PowerIcon : ReceiptIcon;
        return <article className="bill-row card" key={bill.id} aria-label={bill.name}>
          <button className="bill-heading" aria-expanded={open}
            onClick={() => setExpanded(open ? expanded.filter(id => id !== bill.id) : [...expanded, bill.id])}>
            <span className={`entry-icon ${settled ? 'mint' : Icon === PowerIcon ? 'peach' : Icon === Wifi ? 'blue' : ''}`}>
              <Icon size={21} />
            </span>
            <span><strong>{bill.name}</strong>
              <small className={settled ? 'positive' : ''}>{heading} · {bill.cycle}</small>
            </span>
            <span className="bill-value">
              <strong>{settled ? format(paid) : target ? format(remaining) : 'Variable'}</strong>
              {!!extra && <small>{format(extra)} extra</small>}
              {!settled && paid > 0 && <small>{target ? `left of ${format(target)}` : 'Part paid'}</small>}
            </span>
            <ChevronDown size={18} />
          </button>
          {open && <div className="bill-history">
            <small>{target ? `Usual amount ${format(target)}` : 'Amount varies'} · From {readableDate(bill.start_date)}
              {bill.end_date && ` to ${readableDate(bill.end_date)}`}</small>
            {payments.length ? <>
              {payments.length > 1 && <PaymentHistory payments={payments} format={format} getMemberName={getMemberName} />}
              {renderPayments(payments)}
            </> : <p>No payment recorded for {monthLabel}.</p>}
          </div>}
          {!settled && <button className="btn-primary record-payment" onClick={() => onSettleMonth(bill, cycleDateStr, paid)}>
            <Plus size={16} />Record payment
          </button>}
        </article>;
      })}
      {otherPayments.length > 0 && <section className="card stack">
        <div className="between"><h3>Other bill payments</h3>{!bills.length && <strong>{format(cents(totalPaid))}</strong>}</div>
        {renderPayments(otherPayments)}
      </section>}
    </section>
  </div>;
}

function PaymentHistory({ payments, format, getMemberName }: {
  payments: BillPayment[]; format: (value: number) => string; getMemberName: (id: string) => string;
}) {
  const payers = new Map<string, number>();
  for (const entry of payments) {
    for (const payer of entry.expense_payers || []) {
      payers.set(payer.member_id, (payers.get(payer.member_id) || 0) + Number(payer.amount_paid));
    }
  }
  return <>
    {Array.from(payers, ([id, amount]) => <div key={id} className="between">
      <span>{getMemberName(id)} paid</span><strong>{format(amount)}</strong>
    </div>)}
  </>;
}
