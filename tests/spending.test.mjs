// Run with Node 24 using node --test tests/spending.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { memberTotals, monthlySpending } from '../src/lib/spending.ts';

const members = [
  { id: 'a', roster_state: 'active' },
  { id: 'b', roster_state: 'active' },
  { id: 'c', roster_state: 'active' },
  { id: 'd', roster_state: 'archived' },
];
const food = {
  date: '2026-01-31', total_amount: '100.01', recurring_expense_id: null,
  expense_payers: [{ member_id: 'a', amount_paid: '90' }, { member_id: 'b', amount_paid: '10.01' }],
  expense_splits: [{ member_id: 'b', amount_owed: '66.67' }, { member_id: 'd', amount_owed: '33.34' }],
};
const bill = {
  date: '2026-01-01', cycle_date: '2025-12-01', total_amount: 80, recurring_expense_id: 'internet',
  expense_payers: [{ member_id: 'b', amount_paid: 80 }],
  expense_splits: [{ member_id: 'a', amount_owed: 40 }, { member_id: 'b', amount_owed: 40 }],
};
const expenses = [food, bill, { ...bill, date: '2025-12-31' }, { ...bill, date: '2026-02-01' }];

test('monthly shares and paid amounts use the saved roster splits and payment dates', () => {
  const { entries, total, people } = monthlySpending(members, expenses, '2026-01');
  assert.deepEqual(entries, [food, bill]);
  assert.equal(total, 180.01);
  assert.deepEqual(people.map(({member, paid, share}) => [member.id, paid, share]), [
    ['a', 90, 40], ['b', 90.01, 106.67], ['c', 0, 0], ['d', 0, 33.34],
  ]);
  assert.deepEqual(people[0].bills, { paid: 0, share: 40 });
  assert.deepEqual(people[1].bills, { paid: 80, share: 40 });
  assert.deepEqual(people[3].bills, { paid: 0, share: 0 });
  for (const key of ['share', 'paid']) {
    assert.equal(people.reduce((sum, row) => sum + Math.round(row[key] * 100), 0), 18001);
  }
});

test('only active people and archived participants appear in the selected month', () => {
  const empty = monthlySpending(members, expenses, '2026-03');
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.people.map(p => p.member.id), ['a', 'b', 'c']);
  assert.ok(empty.people.every(p => !p.paid && !p.share));
  const paidOnly = { ...bill, expense_payers: [{ member_id: 'd', amount_paid: 80 }] };
  assert.equal(monthlySpending(members, [paidOnly], '2026-01').people[3].paid, 80);
});

test('partial payments count once each and no money is assigned by name or creator ID', () => {
  const roster = members.slice(0, 2).map(member => ({ ...member, roster_name: 'Sam' }));
  const first = { ...bill, labels: ['Partial bill payment'], created_by: 'a' };
  const second = { ...bill, labels: ['Bill paid in full'], date: '2026-01-29' };
  const { total, people } = monthlySpending(roster, [first, second], '2026-01');
  assert.equal(total, 160);
  assert.deepEqual(people.map(p => p.bills), [{ paid: 0, share: 80 }, { paid: 160, share: 80 }]);
  const rows = memberTotals(roster, [food]);
  assert.equal(rows.has('d'), false);
  assert.equal(rows.get('a').share, 0);
});

test('all-time portrait totals stay independent of the selected spending month', () => {
  const before = structuredClone(expenses);
  monthlySpending(members, expenses, '2025-12');
  assert.deepEqual(memberTotals(members, expenses).get('a'), { paid: 90, share: 120 });
  const { paid, share } = memberTotals(members, expenses).get('b');
  assert.equal(Math.round(paid * 100), 25001);
  assert.equal(Math.round(share * 100), 18667);
  assert.deepEqual(expenses, before);
});
