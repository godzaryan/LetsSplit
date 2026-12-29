import type { Expense, RosterMember, Settlement } from './ledger';

/**
 * Export group ledger to CSV format
 */
export function exportToCSV(
  expenses: Expense[],
  settlements: Settlement[],
  members: RosterMember[],
  groupName: string,
  currencySymbol: string,
  getMemberName: (id: string) => string,
  balances: Record<string, number>,
): void {
  const rows: string[][] = [];

  // Header
  rows.push(['LetsSplit Ledger Export', '', '', '', '', '']);
  rows.push(['Group', groupName, '', '', '', '']);
  rows.push(['Exported', new Date().toLocaleString(), '', '', '', '']);
  rows.push([]);

  // Expenses section
  rows.push(['--- EXPENSES ---', '', '', '', '', '']);
  rows.push(['Date', 'Description', 'Amount', 'Paid By', 'Split Type', 'Split Details']);

  expenses.forEach((expense) => {
    const payers = expense.expense_payers
      ?.map((p) => `${getMemberName(p.member_id)} (${currencySymbol}${Number(p.amount_paid).toFixed(2)})`)
      .join('; ') || 'Unknown';

    const splits = expense.expense_splits
      ?.map((s) => `${getMemberName(s.member_id)}: ${currencySymbol}${Number(s.amount_owed).toFixed(2)}`)
      .join('; ') || '';

    rows.push([
      expense.date,
      expense.description,
      `${currencySymbol}${Number(expense.total_amount).toFixed(2)}`,
      payers,
      expense.split_type,
      splits,
    ]);
  });

  rows.push([]);

  // Settlements section
  rows.push(['--- SETTLEMENTS ---', '', '', '', '', '']);
  rows.push(['Date', 'From', 'To', 'Amount', 'Note', '']);

  settlements.forEach((s) => {
    rows.push([
      new Date(s.settled_at).toLocaleDateString(),
      getMemberName(s.from_member),
      getMemberName(s.to_member),
      `${currencySymbol}${Number(s.amount).toFixed(2)}`,
      s.note || '',
      '',
    ]);
  });

  rows.push([]);

  // Net balances
  rows.push(['--- NET BALANCES ---', '', '', '', '', '']);
  rows.push(['Member', 'Net Balance', '', '', '', '']);

  members.forEach((m) => {
    const bal = balances[m.id] || 0;
    const name = getMemberName(m.id);
    rows.push([
      name,
      `${bal >= 0 ? '+' : ''}${currencySymbol}${Math.abs(bal).toFixed(2)}`,
      '', '', '', '',
    ]);
  });

  // Convert to CSV string
  const csvContent = rows
    .map((row) =>
      row.map((cell) => {
        const str = String(cell);
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str;
      }).join(',')
    )
    .join('\n');

  // Download
  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${groupName.replace(/[^a-z0-9]/gi, '_')}_ledger_${new Date().toISOString().split('T')[0]}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
