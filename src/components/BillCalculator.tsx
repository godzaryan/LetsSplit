'use client';

import { useState } from 'react';
import { preload } from 'react-dom';
import { Check, ChevronDown, Copy, Minus, Pencil, Plus, Undo2 } from 'lucide-react';
import { Face } from './ui/Faces';
import { DiningIcon, HouseIcon, PeopleIcon, TravelIcon } from './ui/Icons';
import { money, symbolFor } from '@/lib/display';

const examples = [
  { label: 'Dinner', amount: '2400', count: 4, Icon: DiningIcon },
  { label: 'Rent', amount: '36000', count: 3, Icon: HouseIcon },
  { label: 'Trip', amount: '12800', count: 5, Icon: TravelIcon },
];

// The public calculator is independent of the ledger. Work in whole cents or paise.
function readAmount(value: string) {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})?(?:\.\d{0,2})?$/.test(value.trim())) return 0;
  const [major, minor = ''] = value.trim().replaceAll(',', '').split('.');
  return major.length <= 9 ? Number(major) * 100 + Number(minor.padEnd(2, '0')) : 0;
}

export default function BillCalculator() {
  preload('/faces-0.webp', { as: 'image', type: 'image/webp', fetchPriority: 'high' });
  const [amount, setAmount] = useState(examples[0].amount);
  const [count, setCount] = useState(examples[0].count);
  const [currency, setCurrency] = useState('INR');
  const [previous, setPrevious] = useState<{amount: string; count: number}>();
  const [copying, setCopying] = useState(false);
  const [feedback, setFeedback] = useState<{ split: string; ok: boolean }>();
  const total = readAmount(amount);
  const share = Math.floor(total / count);
  const extra = total % count;
  const format = (n: number) => money(symbolFor(currency), n / 100);
  const result = extra
    ? `${extra} × ${format(share + 1)} and ${count - extra} × ${format(share)}`
    : `${format(share)} each`;
  const split = `${format(total)} for ${count} people · ${result}`;
  const copied = feedback?.split === split && feedback.ok;

  async function copy() {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(split);
      setFeedback({split, ok: true});
    } catch {
      setFeedback({split, ok: false});
    } finally {
      setCopying(false);
    }
  }

  return <section className="split-hero" aria-labelledby="split-heading" onChange={() => { setFeedback(undefined); setPrevious(undefined); }}>
    <div className="intro">
      <h1 id="split-heading">Split bills<br/><span>with friends.</span></h1>
      <p>Divide a bill in seconds. Track shared expenses in LetsSplit and see who owes whom, from dinner out to monthly rent.</p>
      <div className="example-caption">
        <span>Try an example</span>
        {previous && <button onClick={() => {
          setAmount(previous.amount); setCount(previous.count); setFeedback(undefined); setPrevious(undefined);
        }}><Undo2 size={15} /> Undo</button>}
      </div>
      <div className="presets" role="group" aria-label="Try an example">
        {examples.map(({label, Icon, amount: sample, count: people}) =>
          <button key={label} type="button" aria-pressed={sample === amount && people === count}
            onClick={() => {
              if (amount === sample && count === people) return;
              setPrevious({amount, count}); setAmount(sample); setCount(people); setFeedback(undefined);
            }}>
            <Icon size={19} />{label}
          </button>)}
      </div>
    </div>
    <div className="calculator" role="group" aria-label="Bill split calculator">
      <div className="face-fan">{[0, 1, 2, 3].slice(0, count).map(index =>
        <Face large index={index} key={index} />)}
        {count > 4 && <span className="beyond">+{count - 4}</span>}
      </div>
      <div className="between">
        <label htmlFor="bill">Bill total <Pencil size={14} aria-hidden="true" /></label>
        <div className="currency">
          <select value={currency} aria-label="Currency" onChange={e => setCurrency(e.target.value)}>
            {['INR','USD','EUR','GBP'].map(code => <option key={code}>{code}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
      </div>
      <div className="total-field" data-long={amount.length > 7}>
        <span aria-hidden="true">{symbolFor(currency)}</span>
        <input id="bill" inputMode="decimal" autoComplete="off" placeholder="0" maxLength={16}
          value={amount} aria-invalid={!total} aria-describedby={!total ? 'amount-error' : undefined}
          onFocus={e => e.target.select()} onChange={e => setAmount(e.target.value)} />
      </div>
      <div className="between people-count">
        <span className="row"><PeopleIcon size={21}/>People</span>
        <div>
          <button aria-label="Remove one person" disabled={count <= 2} onClick={() => { setCount(count - 1); setPrevious(undefined); setFeedback(undefined); }}><Minus size={18} /></button>
          <strong aria-live="polite">{count}</strong>
          <button aria-label="Add one person" disabled={count >= 99} onClick={() => { setCount(count + 1); setPrevious(undefined); setFeedback(undefined); }}><Plus size={18} /></button>
        </div>
      </div>
      <div className="per-person">
        <div aria-live="polite" aria-atomic="true">
          {total ? <><span>{extra ? 'Split with rounding' : 'Each person pays'}</span>
            <strong className={extra || format(share).length > 9 ? 'compact-split' : ''}>
              {extra ? result : format(share)}
            </strong></> :
            <p id="amount-error" className="danger">Enter a positive amount with up to 9 digits and 2 decimal places.</p>}
        </div>
        <button className="btn-primary" disabled={!total || copying} onClick={copy}>
          {copied ? <Check size={17} /> : <Copy size={17} />}<span aria-live="polite">{copying ? 'Copying…' : copied ? 'Copied' : 'Copy split'}</span>
        </button>
      </div>
      {feedback?.split === split && !feedback.ok && <p className="copy-fallback" role="status">Select to copy manually<br/>{split}</p>}
    </div>
  </section>;
}
