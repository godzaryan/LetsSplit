'use client';

import { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { money } from '@/lib/display';
import { Face } from '../ui/Faces';
import { PeopleIcon } from '../ui/Icons';
import Sheet from '../ui/Sheet';

export type Person = { id: string; name: string; faceIndex: number; faceKey: string };
type Amounts = Record<string, string>;
type PickerProps = { people: Person[]; symbol: string; total: number; onClose: () => void };

export function PayerPicker({ people, symbol, total, payers, onClose, onApply }: PickerProps & {
  payers: Amounts; onApply: (values: Amounts) => void;
}) {
  const [multiple, setMultiple] = useState(Object.keys(payers).length > 1);
  const [amounts, setAmounts] = useState(payers);
  const payments = Object.entries(amounts).filter(([id, amount]) => id && Number(amount) > 0);
  const sum = payments.reduce((acc, [, amount]) => acc + Number(amount), 0);
  const [payer, value] = Object.entries(payers)[0];

  return <Sheet title="Who paid?" className="expense-form" onClose={onClose}>
    {multiple ? <form onSubmit={e => {
      e.preventDefault();
      if (payments.length) onApply(Object.fromEntries(payments));
    }}>
      <p>Enter what each person paid. Leave the others blank.</p>
      <div className="expense-list">
        {people.map(person => <label className="expense-person" key={person.id}>
          <Face index={person.faceIndex} storageKey={person.faceKey} />
          <span>{person.name}</span>
          <span className="expense-number">{symbol}
            <input className="input-field" type="number" inputMode="decimal" step="0.01" min="0"
              aria-label={person.name + ' paid'} value={amounts[person.id] || ''} placeholder="0.00"
              onChange={e => setAmounts({ ...amounts, [person.id]: e.target.value })} />
          </span>
        </label>)}
      </div>
      <div className="expense-footer">
        <div className="between" aria-live="polite">
          <span>Total paid</span><strong>{money(symbol, sum)}</strong>
        </div>
        {total > 0 && Math.round(total * 100) !== Math.round(sum * 100) &&
          <small>This will change the expense from {money(symbol, total)} to {money(symbol, sum)}.</small>}
        <button type="submit" disabled={!payments.length} className="btn-primary">Done</button>
      </div>
    </form> : <>
      <div className="expense-list">
        {people.map(person => <button type="button" key={person.id} className="expense-person"
          aria-pressed={payer === person.id} onClick={() => onApply({ [person.id]: value })}>
          <Face index={person.faceIndex} storageKey={person.faceKey} />
          <span>{person.name}</span>{payer === person.id && <Check size={19} />}
        </button>)}
      </div>
      {people.length > 1 && <button className="expense-multiple row" type="button" onClick={() => setMultiple(true)}>
        <PeopleIcon /> Multiple people paid <ChevronRight size={17} />
      </button>}
    </>}
  </Sheet>;
}

const methods = { equal: 'Equal', exact: 'Exact', percentage: 'Percent', shares: 'Shares' };
export type Split = {
  splitType: keyof typeof methods;
  selectedMembers: Set<string>;
  exactAmounts: Amounts;
  percentages: Amounts;
  shareValues: Amounts;
};

export function previewSplit(members: Person[], total: number, split: Split): Record<string, number> {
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

export function SplitPicker({ people, symbol, total, split, preset, onApply, onClose }: PickerProps & {
  split: Split; preset?: Split; onApply: (value: Split) => void;
}) {
  const [draft, setDraft] = useState(split);
  const { splitType, selectedMembers, exactAmounts, percentages } = draft;
  const preview = previewSplit(people, total, draft);
  const count = selectedMembers.size;
  const all = count === people.length;
  const percent = splitType === 'percentage';
  const shares = splitType === 'shares';
  const field = percent ? 'percentages' : shares ? 'shareValues' : 'exactAmounts';
  const sum = [...selectedMembers].reduce((acc, id) => acc + (Number((percent ? percentages : exactAmounts)[id]) || 0), 0);
  const target = percent ? 100 : total;
  const difference = Math.round((target - sum) * 100) / 100;
  const format = (value: number) => percent ? value + '%' : money(symbol, value);
  const checkSum = percent || (splitType === 'exact' && total > 0);
  const hint = {
    equal: 'Choose who shares this expense equally.',
    exact: 'Enter the amount each person owes.',
    percentage: 'Enter each person’s percentage for a total of 100%.',
    shares: 'Someone with 2 shares owes twice as much as someone with 1.',
  };

  return <Sheet title="Split expense" className="expense-form" onClose={onClose}>
    <form onSubmit={e => {
      e.preventDefault();
      if (count && (!checkSum || difference === 0)) onApply(draft);
    }}>
      {preset && <button className="text-link" type="button" onClick={() => setDraft(preset)}>Use saved bill split</button>}
      <div className="segments" role="group" aria-label="Split method">
        {(Object.keys(methods) as Split['splitType'][]).map(method =>
          <button key={method} type="button" aria-pressed={splitType === method}
            onClick={() => setDraft({ ...draft, splitType: method })}>{methods[method]}</button>)}
      </div>
      <p className="expense-hint">{hint[splitType]}</p>
      <div className="between">
        <strong>{count} of {people.length} selected</strong>
        <button type="button" className="text-link" onClick={() => setDraft({
          ...draft, selectedMembers: new Set(all ? [] : people.map(person => person.id)),
        })}>{all ? 'Clear all' : 'Select all'}</button>
      </div>
      <div className="expense-list">
        {people.map(({ id, name, faceIndex, faceKey }) => {
          const selected = selectedMembers.has(id);
          return <div key={id} className="expense-person">
            <label className="row">
              <input type="checkbox" aria-label={name} checked={selected} onChange={() => {
                const next = new Set(selectedMembers);
                if (selected) next.delete(id);
                else next.add(id);
                setDraft({ ...draft, selectedMembers: next });
              }} />
              <Face index={faceIndex} storageKey={faceKey} />
              <span>{name}
                {selected && total > 0 && (percent || shares) && <small>{money(symbol, preview[id])}</small>}
              </span>
            </label>
            {selected && (splitType === 'equal'
              ? total > 0 && <strong>{money(symbol, preview[id])}</strong>
              : <span className="expense-number">
                {splitType === 'exact' && symbol}
                <input type="number" className="input-field" inputMode={shares ? 'numeric' : 'decimal'}
                  aria-label={name + (percent ? ' percentage' : shares ? ' shares' : ' exact amount')}
                  min={shares ? 1 : 0} max={percent ? 100 : undefined}
                  step={shares ? 1 : 0.01} placeholder={shares ? '1' : '0'}
                  value={draft[field][id] ?? (shares ? '1' : '')}
                  onChange={e => setDraft({ ...draft, [field]: { ...draft[field], [id]: e.target.value } })} />
                {percent && '%'}
              </span>)}
          </div>;
        })}
      </div>
      <div className="expense-footer">
        <div className="between" aria-live="polite">
          {checkSum ? <>
            <span>{format(sum)} of {format(target)}</span>
            {difference !== 0 && <strong className="danger">{format(Math.abs(difference))} {difference > 0 ? 'left' : 'over'}</strong>}
          </> : total > 0 && <><span>Total</span><strong>{money(symbol, total)}</strong></>}
        </div>
        <button className="btn-primary" type="submit" disabled={!count || (checkSum && difference !== 0)}>Done</button>
      </div>
    </form>
  </Sheet>;
}
