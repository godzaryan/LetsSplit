import type { BillPayment } from './bills';

export type SpendingEntry = BillPayment & {
  description: string;
  expense_splits?: { member_id: string; amount_owed: number }[];
};

type Member = { id: string };
type Totals = { paid: number; share: number };

// Use the recorded roster splits, including rounding, rather than re-dividing
// an expense by today's members. A payer need not be a participant.
export function memberTotals(members: Member[], expenses: SpendingEntry[]) {
  const totals = new Map<string, Totals>();
  for (const member of members) totals.set(member.id, { paid: 0, share: 0 });
  for (const entry of expenses) {
    for (const payer of entry.expense_payers ?? []) {
      const row = totals.get(payer.member_id);
      if (row) row.paid += Number(payer.amount_paid);
    }
    for (const split of entry.expense_splits ?? []) {
      const row = totals.get(split.member_id);
      if (row) row.share += Number(split.amount_owed);
    }
  }
  return totals;
}

export function monthlySpending<T extends Member & { roster_state?: string }>(
  members: T[], expenses: SpendingEntry[], month: string,
) {
  // Spending follows the date of payment, even for a different billing cycle.
  const entries = expenses.filter(entry => entry.date.startsWith(month));
  const total = entries.reduce((sum, entry) => sum + Number(entry.total_amount), 0);
  const totals = memberTotals(members, entries);
  const bills = memberTotals(members, entries.filter(entry => entry.recurring_expense_id));
  const people = members.map(member => ({
    member,
    ...totals.get(member.id)!,
    bills: bills.get(member.id)!,
  })).filter(row => row.member.roster_state !== 'archived' || row.share > 0 || row.paid > 0);
  return { entries, total, people };
}
