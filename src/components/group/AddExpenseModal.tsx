'use client';

import { Busy } from '../ui/Brand';
import { createClient } from '@/lib/supabase/client';
import { useState, useRef } from 'react';
import { uploadReceipt } from '@/lib/receipts';
import { Check, ChevronDown, ChevronRight, Paperclip, X } from 'lucide-react';
import { CalendarIcon, ReceiptIcon } from '../ui/Icons';
import { PayerPicker, SplitPicker, previewSplit, type Split, type Person } from './ExpensePeople';
import { Face } from '../ui/Faces';
import Sheet from '../ui/Sheet';
import { money } from '@/lib/display';
import { billForMonth, cents, monthKey, PAID_IN_FULL, PARTIAL_PAYMENT, type Bill } from '@/lib/bills';

interface AddExpenseModalProps {
  groupId: string;
  members: any[];
  currency: string;
  currencySymbol: string;
  currentMemberId: string;
  initialData?: any;
  groupLabels: string[];
  recurringTemplate?: Bill & { split_type?: Split['splitType']; recurring_expense_splits?: SavedShare[] };
  paidAlready?: number;
  paidCycles?: string[];
  cycleDateStr?: string;
  linkedBillName?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

type SavedShare = { member_id: string; amount_owed: number; percentage: number; shares: number };
function splitFromRows(people: Person[], splitType: Split['splitType'], rows: SavedShare[]): Split {
  const saved = (field: 'amount_owed' | 'percentage' | 'shares') =>
    Object.fromEntries(rows.map(row => [row.member_id, String(row[field])]));
  return {
    splitType,
    selectedMembers: new Set(rows.length ? rows.map(row => row.member_id) : people.map(person => person.id)),
    exactAmounts: splitType === 'exact' ? saved('amount_owed') : {},
    percentages: splitType === 'percentage' ? saved('percentage') : {},
    shareValues: splitType === 'shares' ? saved('shares') : {},
  };
}

function monthName(date: string) {
  return new Date(date.slice(0, 7) + '-01T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

// Calendar months are date-only keys. Keep them independent of the browser time zone.
function cycleMonth(first: string, offset: number) {
  const [year, month] = first.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}

export default function AddExpenseModal({
  groupId,
  members,
  currency,
  currencySymbol,
  currentMemberId,
  initialData,
  groupLabels,
  recurringTemplate,
  paidAlready = 0,
  paidCycles = [],
  cycleDateStr,
  linkedBillName,
  onClose,
  onSaved,
}: AddExpenseModalProps) {
  const todayDate = new Date();
  const today = `${monthKey(todayDate)}-${String(todayDate.getDate()).padStart(2, '0')}`;
  const billPayment = !!(recurringTemplate || initialData?.recurring_expense_id);
  const [partial, setPartial] = useState(false);
  const [description, setDescription] = useState<string>(recurringTemplate?.name || initialData?.description || '');
  const [date, setDate] = useState<string>(initialData?.date?.slice(0, 10) ||
    (cycleDateStr && !cycleDateStr.startsWith(monthKey(todayDate)) ? cycleDateStr : today));
  const [selectedLabels, setSelectedLabels] = useState<string[]>(initialData?.labels || []);
  const [panel, setPanel] = useState<'expense' | 'payers' | 'split'>('expense');
  const [moreLabels, setMoreLabels] = useState(false);
  const [saving, setSaving] = useState('');
  const loading = !!saving;
  const [error, setError] = useState('');

  const [monthsPrepaid, setMonthsPrepaid] = useState(1);
  const remaining = cents(Math.max(0, Number(recurringTemplate?.amount || 0) - paidAlready));
  const months = [1, 2, 3, 6, 12].filter(n => {
    if (!recurringTemplate || !cycleDateStr || paidAlready || partial) return false;
    if (['yearly', 'one-time'].includes(recurringTemplate.cycle)) return false;
    const last = cycleMonth(cycleDateStr, n - 1);
    if (recurringTemplate.end_date && last > recurringTemplate.end_date) return false;
    return !paidCycles.some(cycle => cycle >= cycleDateStr && cycle <= last);
  });

  // Payer state — who paid and how much
  const [payers, setPayers] = useState<Record<string, string>>(() => {
    if (initialData?.expense_payers?.length) {
      const p: Record<string, string> = {};
      initialData.expense_payers.forEach((payer: any) => p[payer.member_id] = String(payer.amount_paid));
      return p;
    }
    return { '': remaining ? String(remaining) : '' };
  });

  const people: Person[] = members.map(member => ({
    id: member.id,
    name: member.roster_name || member.users?.display_name || 'Unknown',
    faceIndex: member.faceIndex,
    faceKey: member.faceKey,
  }));

  // New payments default to everyone even if a bill has an optional custom preset.
  const [split, setSplit] = useState<Split>(() =>
    splitFromRows(people, initialData?.split_type || 'equal', initialData?.expense_splits || []));
  const { splitType, selectedMembers, percentages, shareValues } = split;

  // Receipt state
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const receiptRef = useRef<HTMLInputElement>(null);

  const supabase = createClient();

  const total = Object.values(payers).reduce((s, v) => s + (parseFloat(v) || 0), 0);

  const splitPreview = previewSplit(people, total, split);
  const totalSplit = Object.values(splitPreview).reduce((s, v) => s + v, 0);
  const afterPayment = cents(paidAlready + total);
  const adjustSplit = splitType === 'exact' && Math.round(totalSplit * 100) !== Math.round(total * 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!description.trim() || total <= 0) {
      setError('Enter the amount and what it was for.');
      return;
    }

    if (Object.keys(payers).includes('') || selectedMembers.size === 0) {
      setError(!selectedMembers.size ? 'Choose at least one person to split with.' : 'Choose who paid.');
      return;
    }
    if (!billPayment && groupLabels.length > 0 && selectedLabels.length === 0) {
      setError('Please select at least one label for this expense');
      return;
    }

    if (adjustSplit) {
      setError('Split amounts must add up to the total');
      return;
    }

    if (splitType === 'percentage') {
      const totalPct = [...selectedMembers].reduce(
        (s, k) => s + (parseFloat(percentages[k] || '0') || 0), 0
      );
      if (Math.abs(totalPct - 100) > 0.01) {
        setError('Percentages must add up to 100%');
        return;
      }
    }

    if (partial && remaining && cents(total) >= remaining) {
      setError('Choose Paid in full or enter less than the remaining amount.');
      return;
    }
    setSaving(billPayment ? 'Saving payment…' : 'Saving expense…');
    setError('');

    try {
      // A single bill payment can optionally cover several months.
      const loopCount = recurringTemplate && !initialData ? monthsPrepaid : 1;
      let receiptFailed = false;
      if (recurringTemplate) {
        if (!cycleDateStr) throw new Error('Select a billing month.');
        const cycles = Array.from({ length: loopCount }, (_, i) => cycleMonth(cycleDateStr, i));
        const { data, error } = await supabase.from('expenses')
          .select('id, total_amount, labels, recurring_expense_id, cycle_date, date')
          .eq('group_id', groupId).eq('recurring_expense_id', recurringTemplate.id)
          .eq('is_deleted', false).in('cycle_date', cycles);
        if (error || !data) throw new Error('Could not check existing payments. Try again.');
        const latest = billForMonth(recurringTemplate, data);
        if (latest.settled || latest.paid !== cents(paidAlready)) {
          throw new Error('Payments have changed. Close this window and check the bill again.');
        }
      }

      for (let i = 0; i < loopCount; i++) {
        let expenseId = initialData?.id;

        if (initialData) {
          // Update existing expense
          const { error: expError } = await supabase
            .from('expenses')
            .update({
              description: description.trim(),
              labels: selectedLabels,
              total_amount: total,
              currency,
              split_type: splitType,
              date,
            })
            .eq('id', expenseId)
            .select()
            .single();

          if (expError) throw new Error('You do not have permission to edit this expense or it no longer exists.');

          // Delete old payers and splits
          await supabase.from('expense_payers').delete().eq('expense_id', expenseId);
          await supabase.from('expense_splits').delete().eq('expense_id', expenseId);
        } else {
          // Create new expense
          const { data: expense, error: expError } = await supabase
            .from('expenses')
            .insert({
              group_id: groupId,
              description: i > 0 ? `${description.trim()} (Month ${i + 1})` : description.trim(),
              labels: recurringTemplate ? ['Scheduled Expense', partial ? PARTIAL_PAYMENT : PAID_IN_FULL] : selectedLabels,
              total_amount: total,
              currency,
              split_type: splitType,
              date,
              created_by: currentMemberId,
              recurring_expense_id: recurringTemplate?.id || null,
              cycle_date: recurringTemplate && cycleDateStr ? cycleMonth(cycleDateStr, i) : null,
            })
            .select()
            .single();

          if (expError) throw expError;
          expenseId = expense.id;
        }

        // 2. Insert payers
        const payerRows = Object.entries(payers)
          .filter(([, v]) => parseFloat(v) > 0)
          .map(([memberId, amount]) => ({
            expense_id: expenseId,
            member_id: memberId,
            amount_paid: parseFloat(amount),
          }));

        if (payerRows.length > 0) {
          const { error: payerError } = await supabase
            .from('expense_payers')
            .insert(payerRows);
          if (payerError) throw payerError;
        }

        // 3. Insert splits
        const splitRows = Object.entries(splitPreview)
          .filter(([, v]) => v > 0)
          .map(([memberId, amount]) => {
            const baseRow: any = {
              expense_id: expenseId,
              member_id: memberId,
              amount_owed: amount,
            };
            if (splitType === 'percentage') baseRow.percentage = parseFloat(percentages[memberId] || '0');
            if (splitType === 'shares') baseRow.shares = parseInt(shareValues[memberId] || '1');
            return baseRow;
          });

        if (splitRows.length > 0) {
          const { error: splitError } = await supabase
            .from('expense_splits')
            .insert(splitRows);
          if (splitError) throw splitError;
        }

        // 4. Handle receipt
        if (receiptFile) {
          setSaving('Uploading receipt…');
          try {
            const receiptUrl = await uploadReceipt(receiptFile, groupId, expenseId);
            const { error: receiptError } = await supabase
              .from('expenses')
              .update({ receipt_url: receiptUrl })
              .eq('id', expenseId);
            if (receiptError) receiptFailed = true;
          } catch {
            receiptFailed = true;
          }
        }
      }

      const saved = initialData ? 'Changes saved' : !recurringTemplate ? 'Expense added'
        : `${recurringTemplate.name} · ${money(currencySymbol, cents(total * loopCount))} ${partial ? 'part payment' : 'paid'}`;
      onSaved(receiptFailed ? `${saved}. Receipt upload failed.` : saved);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to add expense');
      setSaving('');
    }
  };

  const returnToExpense = () => setPanel('expense');
  const open = (next: typeof panel) => {
    setError('');
    setPanel(next);
  };
  const picker = { people, symbol: currencySymbol, total, onClose: returnToExpense };

  if (panel === 'payers') return <PayerPicker {...picker} payers={payers}
    onApply={values => { setPayers(values); returnToExpense(); }} />;
  if (panel === 'split') {
    const rows = recurringTemplate?.recurring_expense_splits;
    const preset = rows?.length && rows.every(row => people.some(person => person.id === row.member_id))
      ? splitFromRows(people, recurringTemplate?.split_type || 'equal', rows) : undefined;
    return <SplitPicker {...picker} split={split} preset={preset}
      onApply={values => { setSplit(values); returnToExpense(); }} />;
  }

  const payerIds = Object.keys(payers);
  const multi = payerIds.length > 1;
  const payer = people.find(person => person.id === payerIds[0]);
  const amount = payers[payerIds[0]] || '';
  const sharing = people.filter(person => selectedMembers.has(person.id));
  const count = sharing.length;
  const excluded = people.filter(person => !selectedMembers.has(person.id));
  const participants = !excluded.length ? `Everyone (${count})`
    : count === 1 ? sharing[0].name
    : excluded.length === 1 ? `All except ${excluded[0].name}` : `${count} of ${people.length} people`;
  const method = { equal: 'Split equally', percentage: 'By percentage', exact: 'Exact amounts', shares: 'By shares' };
  const owed = Object.values(splitPreview).map(value => Math.round(value * 100));
  const even = owed.every(value => value === owed[0]);
  const perPerson = even ? (owed[0] || 0) / 100 : Math.round(total * 100 / count) / 100;
  const showShare = splitType === 'equal' && total > 0 && count > 1;
  const paidDate = date && new Date(date + 'T12:00:00');
  const dateLabel = !paidDate ? 'Set date' : paidDate.toDateString() === todayDate.toDateString()
    ? 'Today' : paidDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short',
      year: todayDate.getFullYear() === paidDate.getFullYear() ? undefined : 'numeric' });
  const visibleLabels = moreLabels ? groupLabels : groupLabels.filter((label, index) =>
    index < 3 || selectedLabels.includes(label));
  const title = initialData ? (billPayment ? 'Edit payment' : 'Edit expense') : recurringTemplate ? 'Record payment' : 'Add expense';
  const submitLabel = initialData ? 'Save changes' : monthsPrepaid > 1 ? `Record ${monthsPrepaid} payments` : title;

  return <Sheet title={title} className="expense-form"
    onClose={onClose} busy={loading}>
    <form onSubmit={handleSubmit} onInput={() => setError('')}>
      <fieldset disabled={loading} className="expense-fields">
        {recurringTemplate && cycleDateStr && <div className="payment-cycle between">
          <strong>{recurringTemplate.name}<small>{monthName(cycleDateStr)}</small></strong>
          {months.length > 1 && !['one-time', 'yearly'].includes(recurringTemplate.cycle) &&
            <label>Months to pay
              <select aria-label="Months to pay" value={monthsPrepaid} onChange={e => setMonthsPrepaid(Number(e.target.value))}>
                {months.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>}
        </div>}
        {initialData?.recurring_expense_id && <small className="row">
          <CalendarIcon size={16} /> {linkedBillName || 'Bill payment'}{initialData.cycle_date && ` · ${monthName(initialData.cycle_date)}`}
        </small>}
        <div className="expense-entry">
          {recurringTemplate && <small>{monthsPrepaid > 1 ? 'Amount per month' : 'Amount paid'}</small>}
          {multi ? <button type="button" className="expense-value" onClick={() => open('payers')}>
            <output id="expense-amount">{money(currencySymbol, total)}</output><ChevronDown size={19} />
          </button> : <label className="expense-value">
            <span className="expense-currency">{currencySymbol}</span>
            <input aria-label="Amount paid" id="expense-amount" type="number" step="0.01" min="0.01"
              placeholder="0.00" inputMode="decimal" required value={amount}
              style={{ width: `${Math.max(3.7, amount.length + 0.25)}ch` }}
              onChange={e => setPayers({ [payerIds[0]]: e.target.value })} />
            <span aria-hidden="true" className="expense-formatted">{money(currencySymbol, total).slice(currencySymbol.length)}</span>
          </label>}
          {recurringTemplate ? <>
            <div className="segments" role="group" aria-label="Payment type">
              <button type="button" aria-pressed={!partial} onClick={() => { setPartial(false); setError(''); }}>Paid in full</button>
              <button type="button" aria-pressed={partial} onClick={() => {
                setPartial(true); setMonthsPrepaid(1); setError('');
              }}>Partial payment</button>
            </div>
            {cycleDateStr && total > 0 && monthsPrepaid === 1 && <p className="payment-note" aria-live="polite">
              {partial ? remaining ? cents(total) < remaining
                ? `${money(currencySymbol, cents(remaining - total))} will still be due.` : 'This covers the remaining amount.'
                : 'The bill stays open for another payment.'
                : `Clears ${monthName(cycleDateStr)} at ${money(currencySymbol, afterPayment)}.`}
              {!partial && !!remaining && cents(total) !== remaining && ` Usual bill stays ${money(currencySymbol, Number(recurringTemplate.amount))}.`}
            </p>}
          </> : <input type="text" aria-label="Description" id="expense-description" placeholder="What was it for?"
            autoComplete="off" required value={description} onChange={e => setDescription(e.target.value)} />}
        </div>

        <div className="expense-list">
          <button type="button" className="expense-choice" onClick={() => open('payers')}>
            <span>Paid by</span>
            <span className="expense-answer">
              {multi ? `${payerIds.length} people` : payer
                ? <><Face index={payer.faceIndex} storageKey={payer.faceKey} />{payer.name}</>
                : 'Choose payer'}
            </span>
            <ChevronRight size={18} />
          </button>
          <button type="button" className="expense-choice" onClick={() => open('split')}>
            <span>{method[splitType]}
              {showShare && <small>{even ? '' : '≈ '}{money(currencySymbol, perPerson)} each</small>}
              {adjustSplit && <small className="danger">Update amounts</small>}
            </span>
            <span className="expense-answer">
              <span className="expense-faces">{sharing.slice(0, 3).map(person =>
                <Face key={person.id} index={person.faceIndex} storageKey={person.faceKey} />)}</span>
              {participants}
            </span>
            <ChevronRight size={18} />
          </button>
        </div>

        {!billPayment && groupLabels.length > 0 && <div className="expense-tags" role="group" aria-label="Labels">
          <div className="between">
            <strong>{selectedLabels.length ? 'Labels' : 'Choose a label'}</strong>
            {groupLabels.length > 3 && <button type="button" className="text-link" aria-expanded={moreLabels}
              onClick={() => setMoreLabels(!moreLabels)}>{moreLabels ? 'Show less' : 'All labels'} <ChevronDown size={15} /></button>}
          </div>
          <div className="row">
            {visibleLabels.map(label => {
              const chosen = selectedLabels.includes(label);
              return <button type="button" key={label} aria-pressed={chosen}
                onClick={() => {
                  setError('');
                  setSelectedLabels(chosen ? selectedLabels.filter(item => item !== label) : [...selectedLabels, label]);
                }}>{chosen && <Check size={14} />}{label}</button>;
            })}
          </div>
        </div>}

        <div className="expense-extras">
          <label className="expense-day">
            <CalendarIcon size={17} />
            <span>{!billPayment ? dateLabel : dateLabel === 'Today' ? 'Paid today' : `Paid on ${dateLabel}`}</span>
            <input aria-label="Expense date" type="date" value={date} id="expense-date" required
              onChange={e => setDate(e.target.value)} />
          </label>
          <button type="button" onClick={() => receiptRef.current?.click()}>
            <Paperclip size={16} /> {receiptFile || initialData?.receipt_url ? 'Replace receipt' : 'Receipt'}
          </button>
          <input ref={receiptRef} type="file" accept="image/*,.pdf" hidden aria-label="Attach receipt"
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > 5 * 1024 * 1024) {
                setError('Choose a receipt smaller than 5 MB.');
                return;
              }
              setReceiptFile(file);
              setReceiptPreview(null);
              if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = () => setReceiptPreview(reader.result as string);
                reader.readAsDataURL(file);
              }
            }} />
        </div>
        {receiptFile && <div className="row expense-file">
          {receiptPreview ? <img src={receiptPreview} alt="" width="44" height="44" /> : <ReceiptIcon />}
          <span>{receiptFile.name}<small>{(receiptFile.size / 1024).toFixed(0)} KB</small></span>
          <button type="button" aria-label="Remove receipt" className="round"
            onClick={() => { setReceiptFile(null); setReceiptPreview(null); }}><X size={17} /></button>
        </div>}
      </fieldset>

      <div className="expense-footer">
        {monthsPrepaid > 1 && <p>{monthsPrepaid} payments totaling <strong>{money(currencySymbol, total * monthsPrepaid)}</strong> will be recorded.</p>}
        {error && <p role="alert" className="danger">{error}</p>}
        <button id="expense-submit" type="submit" className="btn-primary" disabled={loading}>
          {loading ? <Busy>{saving}</Busy> : submitLabel}
        </button>
      </div>
    </form>
  </Sheet>;
}
