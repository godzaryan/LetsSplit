import assert from 'node:assert/strict';
import test from 'node:test';
import { billAmount, createBillCalendar, initialRent, localDate, priceForBill } from '../src/lib/bills.ts';
import { presetRows, splitFromRows } from '../src/lib/splits.ts';
import { memberBalances } from '../src/lib/ledger.ts';

const members = [{ id: 'a' }, { id: 'b' }];
const variable = { variable: true, amount: '' };

test('new groups start with editable monthly Rent, using the local calendar', () => {
  const date = new Date(2027, 0, 1, 0, 10);
  assert.equal(localDate(date), '2027-01-01');
  assert.deepEqual(initialRent(variable, date), {
    name: 'Rent', amount: 0, start_date: '2027-01-01', cycle: 'monthly',
  });
  assert.equal(initialRent(priceForBill(8200), date).amount, 8200);
});

test('changing a bill type never turns an empty or invalid fixed price into a variable bill', () => {
  assert.deepEqual(priceForBill(0), variable);
  assert.deepEqual(priceForBill('0.00'), variable);
  assert.deepEqual(priceForBill(125.50), { variable: false, amount: '125.5' });
  assert.equal(billAmount({ variable: true, amount: '7500' }), 0);
  for (const amount of ['', '0', '-1', '0.001', '1.203', '1e10', 'NaN', 'Infinity']) {
    assert.throws(() => billAmount({ variable: false, amount }), /positive amount/);
  }
});

test('bill names do not determine visibility, pricing or which bill receives a payment', () => {
  const names = ['Maid', 'Cylinder', 'Electricity Bill', 'Water', 'Rent', 'MAID', 'Maid'];
  const bills = names.map((name, i) => ({
    id: String(i), name, amount: i % 2 ? 0 : 500, start_date: '2026-12-01', cycle: 'monthly',
  }));
  const payment = { recurring_expense_id: '0', total_amount: 500, date: '2026-12-10', cycle_date: '2026-12-01' };
  const month = createBillCalendar(bills, [payment])('2026-12');
  assert.deepEqual(month.entries.map(row => row.target), [500, 0, 500, 0, 500, 0, 500]);
  assert.equal(month.left, 6);
  assert.equal(month.entries[0].paid, 500);
  assert.equal(month.entries[6].paid, 0);
  assert.equal(createBillCalendar([{ ...bills[0], name: 'Different name', amount: 0 }], [payment])('2026-12').left, 0);
});

test('variable split presets keep member IDs and weights with no scheduled total', () => {
  const original = [
    { id: 'one', member_id: 'a', amount_owed: 25, percentage: 25 },
    { id: 'two', member_id: 'b', amount_owed: 75, percentage: 75 },
  ];
  const preset = splitFromRows(members, 'percentage', original);
  const rows = presetRows(members, 0, preset, original);
  assert.deepEqual(rows.map(r => [r.id, r.member_id, r.amount_owed, r.percentage]), [
    ['one', 'a', 0, 25], ['two', 'b', 0, 75],
  ]);
  const exact = splitFromRows(members, 'exact', original);
  assert.throws(() => presetRows(members, 101, exact, original), /Update the split/);
  assert.equal(presetRows(members, 100, exact, original)[1].amount_owed, 75);
  assert.equal(original[0].amount_owed, 25);
});

test('shared balance calculation counts bills, other expenses and transfers once', () => {
  const entries = [
    { recurring_expense_id: 'rent', expense_payers: [{ member_id: 'a', amount_paid: 100 }],
      expense_splits: [{ member_id: 'a', amount_owed: 40 }, { member_id: 'b', amount_owed: 60 }] },
    { expense_payers: [{ member_id: 'b', amount_paid: 40 }], expense_splits: [{ member_id: 'a', amount_owed: 40 }] },
  ];
  const transfers = [{ from_member: 'b', to_member: 'a', amount: 15 }];
  assert.deepEqual(memberBalances(members, entries, transfers), { a: 5, b: -5 });
  assert.deepEqual(memberBalances(members, entries, []), { a: 20, b: -20 });
});
