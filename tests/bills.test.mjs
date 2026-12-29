// Run with Node 24 using node --test tests/bills.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { activeInMonth, billForMonth, PAID_IN_FULL, PARTIAL_PAYMENT } from '../src/lib/bills.ts';

const rent = Object.freeze({ id: 'rent', amount: 8200, cycle: 'monthly', start_date: '2026-01-01' });
const payment = (amount, status) => ({
  total_amount: amount,
  labels: status ? ['Scheduled Expense', status] : ['Scheduled Expense'],
});

test('an adjusted final payment closes only its billing month', () => {
  const current = billForMonth(rent, [payment(7500, PAID_IN_FULL)]);
  assert.equal(current.settled, true);
  assert.equal(current.paid, 7500);
  assert.equal(current.remaining, 0);
  assert.equal(billForMonth(rent, []).remaining, 8200);
});

test('a partial payment leaves a balance until completion', () => {
  const first = payment(7500, PARTIAL_PAYMENT);
  assert.equal(billForMonth(rent, [first]).remaining, 700);
  assert.equal(billForMonth(rent, [first, payment(700, PAID_IN_FULL)]).paid, 8200);
  assert.equal(billForMonth(rent, [first, payment(500, PAID_IN_FULL)]).remaining, 0);
  assert.equal(billForMonth(rent, [payment(8199.99, PARTIAL_PAYMENT)]).remaining, 0.01);
});

test('existing payments still use the bill target and preserve excess payments', () => {
  assert.equal(billForMonth(rent, [payment(3000)]).remaining, 5200);
  assert.equal(billForMonth(rent, [payment(3000), payment(5200)]).settled, true);
  assert.equal(billForMonth(rent, [payment(8300)]).extra, 100);
});

test('variable bills distinguish open, partially paid, final and legacy payments', () => {
  const variable = { ...rent, amount: 0 };
  assert.equal(billForMonth(variable, []).settled, false);
  assert.equal(billForMonth(variable, [payment(45, PARTIAL_PAYMENT)]).settled, false);
  assert.equal(billForMonth(variable, [payment(45, PAID_IN_FULL)]).settled, true);
  assert.equal(billForMonth(variable, [payment(45)]).settled, true);
});

test('calendar includes only the configured months, including schedule boundaries', () => {
  const limited = { ...rent, start_date: '2026-02-14', end_date: '2026-04-03' };
  assert.deepEqual(['01', '02', '03', '04', '05'].map(m => activeInMonth(limited, '2026-' + m)),
    [false, true, true, true, false]);
  assert.equal(activeInMonth({ ...rent, cycle: 'one-time' }, '2027-01'), false);
  assert.equal(activeInMonth({ ...rent, cycle: 'yearly' }, '2027-01'), true);
  assert.equal(activeInMonth({ ...rent, cycle: 'yearly' }, '2027-02'), false);
});
