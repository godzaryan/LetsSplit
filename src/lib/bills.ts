import type { SplitType, SavedShare } from './splits';

export type Bill = {
  id: string;
  name: string;
  cycle: string;
  start_date: string;
  end_date?: string | null;
  amount: number;
  split_type?: SplitType;
  recurring_expense_splits?: SavedShare[];
};

export type BillPrice = { variable: boolean; amount: string };

// The existing calendar stores zero for an unknown amount. A payment must still be positive.
export function priceForBill(amount?: number): BillPrice {
  const variable = amount !== undefined && Number(amount) === 0;
  return { variable, amount: variable || amount === undefined ? '' : String(amount) };
}

export function billAmount(price: BillPrice) {
  if (price.variable) return 0;
  const amount = Number(price.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e10 || cents(amount) !== amount) {
    throw new Error('Enter a positive amount with up to two decimal places.');
  }
  return amount;
}

export function localDate(date = new Date()) {
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
}

export function initialRent(price: BillPrice, date = new Date()) {
  return { name: 'Rent', cycle: 'monthly', amount: billAmount(price), start_date: monthKey(date) + '-01' };
}

export type BillPayment = {
  id: string;
  total_amount: number;
  labels: string[] | null;
  date: string;
  recurring_expense_id: string | null;
  cycle_date: string | null;
  expense_payers?: { member_id: string; amount_paid: number }[];
};

// New bill payments use the existing expense labels. Older rows keep their original
// target-based status. Ordinary expenses never participate in bill reconciliation.
export const PAID_IN_FULL = 'Bill paid in full';
export const PARTIAL_PAYMENT = 'Partial bill payment';

export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function activeInMonth(bill: Bill, month: string) {
  const start = bill.start_date.slice(0, 7);
  if (month < start || (bill.end_date && month > bill.end_date.slice(0, 7))) return false;
  if (bill.cycle === 'one-time') return month === start;
  if (bill.cycle === 'yearly') return month.slice(5) === start.slice(5);
  return true;
}

export const cents = (value: number) => Math.round(value * 100) / 100;

export function billForMonth<T extends BillPayment>(bill: Bill, payments: T[]) {
  const target = Number(bill.amount || 0);
  const paid = cents(payments.reduce((sum, entry) => sum + Number(entry.total_amount), 0));
  const final = payments.some(entry => entry.labels?.includes(PAID_IN_FULL));
  const settled = final || (target > 0 ? paid >= target
    : payments.some(entry => !entry.labels?.includes(PARTIAL_PAYMENT)));
  const remaining = settled ? 0 : cents(Math.max(0, target - paid));
  const extra = !final && target > 0 ? cents(Math.max(0, paid - target)) : 0;
  return { bill, payments, target, paid, settled, remaining, extra };
}

// Index payments once so the tab count and the calendar use the same billing cycles.
export function createBillCalendar<T extends BillPayment>(recurringExpenses: Bill[], expenses: T[]) {
  const payments = new Map<string, T[]>();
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

  return (month: string) => {
    const entries = recurringExpenses.filter(bill => activeInMonth(bill, month))
      .map(bill => billForMonth(bill, payments.get(month + bill.id) ?? []));
    const left = entries.filter(item => !item.settled).length;
    return { entries, left, hasHistory: history.has(month) };
  };
}
