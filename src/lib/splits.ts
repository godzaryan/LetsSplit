type Member = { id: string };
type Amounts = Record<string, string>;
export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';
export type SavedShare = {
  id?: string;
  member_id: string;
  amount_owed: number;
  percentage?: number | null;
  shares?: number | null;
};

export type Split = {
  splitType: SplitType;
  selectedMembers: Set<string>;
  exactAmounts: Amounts;
  percentages: Amounts;
  shareValues: Amounts;
};

export function splitFromRows(people: Member[], splitType: Split['splitType'], rows: SavedShare[]): Split {
  const saved = (field: 'amount_owed' | 'percentage' | 'shares') =>
    Object.fromEntries(rows.map(row => [row.member_id, String(row[field] ?? (field === 'shares' ? 1 : 0))]));
  return {
    splitType,
    selectedMembers: new Set(rows.length ? rows.map(row => row.member_id) : people.map(person => person.id)),
    exactAmounts: splitType === 'exact' ? saved('amount_owed') : {},
    percentages: splitType === 'percentage' ? saved('percentage') : {},
    shareValues: splitType === 'shares' ? saved('shares') : {},
  };
}

export function previewSplit(members: Member[], total: number, split: Split): Record<string, number> {
  const { splitType, selectedMembers, exactAmounts, percentages, shareValues } = split;
  const activeMembers = members.filter(m => selectedMembers.has(m.id));
  if (activeMembers.length === 0 || total <= 0) return {};

  const result: Record<string, number> = {};

  switch (splitType) {
    case 'equal': {
      const perPerson = Math.floor((total * 100) / activeMembers.length) / 100;
      const remainder = Math.round((total - perPerson * activeMembers.length) * 100) / 100;
      activeMembers.forEach((m, i) => {
        result[m.id] = perPerson + (i === 0 ? remainder : 0);
      });
      break;
    }
    case 'exact': {
      activeMembers.forEach(m => {
        result[m.id] = parseFloat(exactAmounts[m.id] || '0') || 0;
      });
      break;
    }
    case 'percentage': {
      activeMembers.forEach(m => {
        const pct = parseFloat(percentages[m.id] || '0') || 0;
        result[m.id] = Math.round((total * pct) / 100 * 100) / 100;
      });
      break;
    }
    case 'shares': {
      const totalShares = activeMembers.reduce(
        (sum, m) => sum + (parseInt(shareValues[m.id] || '1') || 1),
        0
      );
      activeMembers.forEach(m => {
        const shares = parseInt(shareValues[m.id] || '1') || 1;
        result[m.id] = Math.round((total * shares) / totalShares * 100) / 100;
      });
      break;
    }
  }

  return result;
}

export function presetRows(people: Member[], amount: number, split: Split, previous: SavedShare[]) {
  const selected = people.filter(p => split.selectedMembers.has(p.id));
  if (!selected.length) throw new Error('Choose at least one person for the split.');
  const { splitType, exactAmounts, percentages, shareValues } = split;
  const preview = previewSplit(selected, amount, split);
  const rows = selected.map(({ id }) => {
    const saved = previous.find(row => row.member_id === id);
    return {
      ...(saved?.id ? { id: saved.id } : {}),
      member_id: id,
      amount_owed: splitType === 'exact' ? Number(exactAmounts[id] || 0) : preview[id] ?? 0,
      percentage: splitType === 'percentage' ? Number(percentages[id] || 0) : null,
      shares: splitType === 'shares' ? Number(shareValues[id] || 1) : null,
    };
  });
  if (splitType === 'exact' && amount > 0) {
    const sum = rows.reduce((total, row) => total + Math.round(row.amount_owed * 100), 0);
    if (sum !== Math.round(amount * 100)) throw new Error('Update the split preset to match the new amount.');
  }
  return rows;
}
