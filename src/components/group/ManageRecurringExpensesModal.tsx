'use client';

import { useState } from 'react';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { billAmount, localDate, priceForBill, type Bill } from '@/lib/bills';
import { errorMessage, money } from '@/lib/display';
import type { RosterMember } from '@/lib/ledger';
import { presetRows, splitFromRows, type Split } from '@/lib/splits';
import { Busy } from '../ui/Brand';
import Sheet from '../ui/Sheet';
import { CalendarIcon } from '../ui/Icons';
import BillAmountFields from './BillAmountFields';
import { pickerPeople, SplitPicker } from './ExpensePeople';

interface Props {
  groupId: string;
  members: RosterMember[];
  currencySymbol: string;
  currentMemberId: string;
  recurringExpenses: Bill[];
  onClose: (changed?: boolean) => void;
}

const cycles = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly', 'one-time': 'One-time' };

export default function ManageRecurringExpensesModal(props: Props) {
  const { recurringExpenses, currencySymbol, onClose } = props;
  const [editing, setEditing] = useState<Bill | 'new' | null>(null);
  const [removing, setRemoving] = useState<Bill | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function removeBill() {
    if (!removing || busy) return;
    setBusy(true);
    setError('');
    const { error } = await createClient().from('recurring_expenses')
      .update({ is_active: false }).eq('id', removing.id).eq('group_id', props.groupId).select('id').single();
    if (!error) return onClose(true);
    setError('Couldn’t remove the bill. Please try again.');
    setBusy(false);
  }

  if (editing) return <BillEditor {...props} bill={editing === 'new' ? undefined : editing} back={() => setEditing(null)} />;
  if (removing) return <Sheet title="Remove bill?" busy={busy} onClose={() => setRemoving(null)}>
    <div className="stack">
      <p>Stop scheduling <strong>{removing.name}</strong>? Payments you’ve already recorded will stay in Bills.</p>
      {error && <p className="danger" role="alert">{error}</p>}
      <button disabled={busy} className="btn-primary" onClick={removeBill}>
        {busy ? <Busy>Removing…</Busy> : 'Remove bill'}
      </button>
      <button disabled={busy} className="btn-secondary" onClick={() => setRemoving(null)}>Cancel</button>
    </div>
  </Sheet>;

  return <Sheet title="Manage bills" className="manage-bills" onClose={() => onClose()}>
    <div className="stack">
      {recurringExpenses.length === 0 && <p>No bills yet. Add one to start tracking payments.</p>}
      {recurringExpenses.map(bill => <div className="bill-setting" key={bill.id}>
        <span className="entry-icon"><CalendarIcon size={20} /></span>
        <div><strong>{bill.name}</strong>
          <small>{Number(bill.amount) === 0 ? 'Variable' : money(currencySymbol, Number(bill.amount))} · {bill.cycle}</small>
        </div>
        <button className="btn-secondary" aria-label={`Edit ${bill.name}`} onClick={() => setEditing(bill)}>Edit</button>
        <button className="round danger" aria-label={`Remove ${bill.name}`}
          onClick={() => { setRemoving(bill); setError(''); }}><Trash2 size={17} /></button>
      </div>)}
      <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={18} />Add bill</button>
    </div>
  </Sheet>;
}

function BillEditor({ bill, groupId, members, currencySymbol, currentMemberId, onClose, back }: Props & {
  bill?: Bill; back: () => void;
}) {
  const [name, setName] = useState(bill?.name ?? '');
  const [price, setPrice] = useState(() => priceForBill(bill?.amount));
  const [cycle, setCycle] = useState(bill?.cycle ?? 'monthly');
  const [start, setStart] = useState(() => bill?.start_date ?? localDate());
  const [end, setEnd] = useState(bill?.end_date ?? '');
  const [editingSplit, setEditingSplit] = useState(false);
  const [preset, setPreset] = useState<Split | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedWithoutPreset, setSavedWithoutPreset] = useState(false);
  const people = pickerPeople(members.filter(m => m.roster_state !== 'archived'));
  const saved = bill?.recurring_expense_splits ?? [];
  const splitType = preset?.splitType ?? bill?.split_type ?? 'equal';

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError('Enter a bill name.');
    if (end && end < start) return setError('The end date must be on or after the start date.');
    setBusy(true);
    setError('');
    let billSaved = false;
    try {
      const amount = billAmount(price);
      const fields = { name: name.trim(), amount, cycle, start_date: start, end_date: end || null, split_type: splitType };
      const rows = preset && presetRows(people, amount, preset, saved);
      const db = createClient();
      const bills = db.from('recurring_expenses');
      const change = bill
        ? bills.update(fields).eq('group_id', groupId).eq('id', bill.id).eq('is_active', true)
        : bills.insert({ ...fields, group_id: groupId, created_by: currentMemberId });
      const { data, error } = await change.select('id').single();
      if (error) throw error;
      billSaved = true;

      // A rename or price change must leave the saved split and all posted payments alone.
      if (rows) {
        const { error: splitError } = await db.from('recurring_expense_splits')
          .upsert(rows.map(row => ({ ...row, recurring_expense_id: data.id })), { defaultToNull: false });
        if (splitError) throw splitError;
        const removed = saved.filter(s => !rows.some(row => row.id === s.id)).map(s => s.id);
        if (removed.length) {
          const { error: removeError } = await db.from('recurring_expense_splits')
            .delete().eq('recurring_expense_id', data.id).in('id', removed);
          if (removeError) throw removeError;
        }
      }
      onClose(true);
    } catch (err) {
      if (billSaved) setSavedWithoutPreset(true);
      else setError(errorMessage(err, 'Couldn’t save the bill. Please try again.'));
      setBusy(false);
    }
  }

  if (savedWithoutPreset) return <Sheet title="Bill saved" onClose={() => onClose(true)}>
    <div className="stack">
      <p role="alert">We couldn’t finish saving the split. Edit this bill to check the preset before using it.</p>
      <button className="btn-primary" onClick={() => onClose(true)}>Done</button>
    </div>
  </Sheet>;

  if (editingSplit) {
    const active = saved.filter(row => people.some(p => p.id === row.member_id));
    return <SplitPicker people={people} symbol={currencySymbol} total={price.variable ? 0 : Number(price.amount)}
      savingPreset split={preset ?? splitFromRows(people, splitType, active)}
      onClose={() => setEditingSplit(false)}
      onApply={value => { setPreset(value); setError(''); setEditingSplit(false); }} />;
  }

  return <Sheet title={bill ? 'Edit bill' : 'New bill'} className="manage-bills" busy={busy} onClose={back}>
    <form onSubmit={save} onInput={() => setError('')}>
      <fieldset disabled={busy} className="stack">
        <label>Bill name
          <input className="input-field" value={name} onChange={e => setName(e.target.value)} required placeholder="e.g. Rent" />
        </label>
        <BillAmountFields price={price} onChange={setPrice} symbol={currencySymbol} />
        <div className="bill-cycle">
          <label htmlFor="bill-cycle">Cycle</label>
          <select id="bill-cycle" className="input-field" value={cycle} onChange={e => setCycle(e.target.value)}>
            {Object.entries(cycles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="bill-dates">
          <label>Start date<input type="date" className="input-field" value={start} onChange={e => setStart(e.target.value)} required /></label>
          <label>End date (optional)<input type="date" className="input-field" value={end} min={start} onChange={e => setEnd(e.target.value)} /></label>
        </div>
        {people.length > 0 && <div>
          <button className="between bill-preset" type="button" onClick={() => setEditingSplit(true)}>
            {preset || saved.length ? 'Edit split preset' : 'Optional split preset'}<ChevronRight size={17} />
          </button>
          <small>Payments start with an equal split. You can apply a preset when you pay.</small>
        </div>}
        {error && <p className="danger" role="alert">{error}</p>}
        <button type="submit" className="btn-primary">{busy ? <Busy>Saving…</Busy> : 'Save bill'}</button>
      </fieldset>
    </form>
  </Sheet>;
}
