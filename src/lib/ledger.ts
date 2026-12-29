import type { BillPayment } from './bills';
import type { SavedShare, SplitType } from './splits';

export type Group = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  currency: string;
  invite_code: string;
  invite_expires_at: string | null;
  labels: string[] | null;
  allow_any_member_to_edit_expenses: boolean;
};

// Membership IDs belong to the ledger. An account can access a group without being a participant.
export type Membership = {
  id: string;
  status: string;
  joined_at: string | null;
  roster_state: string;
  roster_name: string;
  payment_upi: string;
  users: { display_name: string | null; email: string | null; avatar_url: string | null } | null;
};

export type RosterMember = Membership & { faceIndex: number; faceKey: string };

export type Expense = BillPayment & {
  description: string;
  created_at: string;
  created_by: string;
  split_type: SplitType;
  receipt_url: string | null;
  expense_splits: SavedShare[];
};

export type Settlement = {
  id: string;
  from_member: string;
  to_member: string;
  amount: number;
  note: string | null;
  settled_at: string;
};

export function memberBalances(members: { id: string }[], expenses: Expense[], settlements: Settlement[]) {
  const balances: Record<string, number> = Object.fromEntries(members.map(m => [m.id, 0]));
  function add(id: string, amount: number) {
    if (balances[id] !== undefined) balances[id] += amount;
  }
  for (const expense of expenses) {
    for (const payer of expense.expense_payers ?? []) add(payer.member_id, Number(payer.amount_paid));
    for (const split of expense.expense_splits ?? []) add(split.member_id, -Number(split.amount_owed));
  }
  for (const transfer of settlements) {
    add(transfer.from_member, Number(transfer.amount));
    add(transfer.to_member, -Number(transfer.amount));
  }
  return balances;
}
