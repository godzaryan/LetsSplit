'use client';

import { Busy } from '../ui/Brand';
import { useState, useRef } from 'react';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import BillAmountFields from '../group/BillAmountFields';
import { initialRent, priceForBill } from '@/lib/bills';
import { money, symbolFor } from '@/lib/display';
import { Face, FacePicker, portraitCount, rememberPortrait } from '../ui/Faces';
import Sheet from '../ui/Sheet';
import ShareInvite, { type Invitation } from './ShareInvite';

const steps = ['Name your group', 'Who’s splitting?', 'Monthly rent', 'Review your group'];
type Person = { name: string; face: number };

export default function GroupOnboardingWizard({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const router = useProgressRouter();
  const [createdGroup, setCreatedGroup] = useState<(Invitation & { id: string }) | null>(null);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [people, setPeople] = useState<Person[]>([{ name: '', face: 0 }]);
  const [index, setIndex] = useState(0);
  const [includeRent, setIncludeRent] = useState(true);
  const [rent, setRent] = useState(() => priceForBill(0));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('Creating group…');
  const [incomplete, setIncomplete] = useState('');
  const [discard, setDiscard] = useState(false);
  const saving = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const stepHeading = useRef<HTMLDivElement>(null);
  const person = people[index];
  const roster = people.filter(p => p.name.trim());
  const duplicate = new Set(roster.map(p => p.name.trim().toLowerCase())).size !== roster.length;
  const symbol = symbolFor(currency);

  function updatePerson(change: Partial<Person>) {
    setPeople(people.map((p, i) => i === index ? { ...p, ...change } : p));
  }

  function move(next: number) {
    setError('');
    setStep(next);
    requestAnimationFrame(() => {
      stepHeading.current?.closest('dialog')?.scrollTo(0, 0);
      stepHeading.current?.focus({ preventScroll: true });
    });
  }

  function close() {
    if (busy) return;
    if (!incomplete && (name.trim() || roster.length || rent.amount)) setDiscard(true);
    else onClose();
  }

  function openGroup(id: string) {
    onClose();
    router.push(`/dashboard/group/${id}`);
    router.refresh();
  }

  async function createGroup() {
    if (saving.current || !name.trim() || duplicate || incomplete) return;
    saving.current = true;
    setBusy(true);
    setError('');
    let created = '';
    let ownerSaved = false;
    let peopleSaved = false;
    let portraitsSaved = true;
    try {
      const bill = includeRent ? initialRent(rent) : null;
      const supabase = createClient();
      const { data: group, error: groupError } = await supabase.from('groups').insert({
        name: name.trim(), currency, created_by: accountId,
        labels: ['Rent', 'Utilities', 'Groceries', 'Food'],
      }).select('id,invite_code,invite_expires_at').single();
      if (groupError) throw groupError;
      created = group.id;

      // The owner is an access row. Only the people explicitly listed below enter splits.
      const { data: owner, error: ownerError } = await supabase.from('group_members').insert({
        group_id: created, user_id: accountId, role: 'owner', added_by: accountId,
      }).select().single();
      if (ownerError) throw ownerError;
      ownerSaved = true;

      if (roster.length) {
        setStage('Adding people…');
        const rows = roster.map(p => ({
          group_id: created, ghost_name: p.name.trim(), is_ghost: true, status: 'approved',
          role: 'member', added_by: accountId,
        }));
        const { data, error: rosterError } = await supabase.from('group_members').insert(rows).select('id,ghost_name');
        if (rosterError) throw rosterError;
        for (const row of data ?? []) {
          const choice = roster.find(p => p.name.trim() === row.ghost_name);
          if (choice && !rememberPortrait(`${accountId}.${row.id}`, choice.face)) portraitsSaved = false;
        }
      }
      peopleSaved = true;

      if (bill) {
        setStage('Saving rent…');
        const { error: billError } = await supabase.from('recurring_expenses').insert({
          ...bill, group_id: created, created_by: owner.id,
        });
        if (billError) throw billError;
      }
      if (!portraitsSaved) {
        setIncomplete(created);
        setError('Group saved. This browser blocked portrait storage. You can choose the pictures again from People.');
        setBusy(false);
        return;
      }
      setBusy(false);
      setCreatedGroup(group);
    } catch (err) {
      // Never resubmit a completed group insert when a later setup action fails.
      if (created) {
        setIncomplete(ownerSaved ? created : 'owner');
        setError(!ownerSaved ? 'The group was created, but access could not be confirmed. Check My groups before trying again.'
          : peopleSaved ? 'Group created. Check Bills to finish adding your scheduled payments.'
          : 'Group created. Check People before adding any missing members or bills.');
        router.refresh();
      } else {
        setError(err instanceof Error ? err.message : 'Could not create the group. Check your connection and try again.');
        saving.current = false;
      }
      setBusy(false);
    }
  }

  if (createdGroup) return <Sheet title="Group created" onClose={() => openGroup(createdGroup.id)}>
    <div className="stack">
      <ShareInvite group={createdGroup} />
      <button className="btn-secondary" onClick={() => openGroup(createdGroup.id)}>Open group<ChevronRight size={18} /></button>
    </div>
  </Sheet>;

  return <Sheet title={discard ? 'Discard setup?' : 'New group'} onClose={close} busy={busy} className="wizard">
    {discard ? <div className="stack">
      <p>Your group hasn’t been saved yet.</p>
      <button className="btn-primary" onClick={() => setDiscard(false)}>Keep editing</button>
      <button className="btn-secondary danger" onClick={onClose}>Discard</button>
    </div> : <>
      <div className="progress" aria-hidden="true">{steps.map((s, i) => <span key={s} data-lit={i <= step} />)}</div>
      <form onSubmit={e => { e.preventDefault(); if (step < 3) move(step + 1); else void createGroup(); }}>
        <div key={step} className="step stack">
          <div className="step-heading" ref={stepHeading} tabIndex={-1} aria-live="polite">
            <small>Step {step + 1} of 4</small>
            <h3>{steps[step]}</h3>
          </div>
          {step === 0 && <>
            <div className="welcome-faces" aria-hidden="true">{[0,1,2,3].map(i => <Face key={i} index={i} large />)}</div>
            <label>Group name<input className="input-field" required maxLength={100} placeholder="Flat 302" value={name} onChange={e => setName(e.target.value)} /></label>
            <label>Currency<select className="input-field" value={currency} onChange={e => setCurrency(e.target.value)}>
              <option value="INR">₹ Indian rupee</option><option value="USD">$ US dollar</option><option value="EUR">€ Euro</option>
            </select></label>
          </>}
          {step === 1 && <>
            <p>Add everyone who shares expenses, including yourself. You can invite people to access the group later.</p>
            <div className="people-chips">
              {people.map((p, i) => <button key={i} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>
                <Face index={p.face} /><span>{p.name.trim() || `Person ${i + 1}`}</span>
              </button>)}
              <button type="button" disabled={!person.name.trim() || duplicate} onClick={() => {
                const empty = people.findIndex(p => !p.name.trim());
                if (empty >= 0) setIndex(empty);
                else {
                  const face = Array.from({length: portraitCount}, (_, i) => i).find(n => !people.some(p => p.face === n)) ?? 0;
                  setPeople([...people, {name: '', face}]);
                  setIndex(people.length);
                }
                input.current?.focus();
              }}><Plus size={16} />Add person</button>
            </div>
            <div className="row">
              <input className="input-field" aria-label="Person’s name" ref={input} placeholder="Enter a name" maxLength={100} value={person.name}
                onChange={e => updatePerson({ name: e.target.value })} />
              {people.length > 1 && <button type="button" className="round" aria-label="Remove person" onClick={() => {
                setPeople(people.filter((_, i) => i !== index)); setIndex(Math.max(0, index - 1));
              }}><X size={18} /></button>}
            </div>
            {duplicate && <p className="danger" role="alert">Give each person a distinct name so payments are clear.</p>}
            <FacePicker key={index} value={person.face} onChange={face => updatePerson({ face })} />
            <small>Portrait choices are saved on this browser.</small>
          </>}
          {step === 2 && <>
            <label className="row rent-choice">
              <input type="checkbox" checked={includeRent} onChange={e => setIncludeRent(e.target.checked)} />
              Rent
            </label>
            {includeRent && <BillAmountFields price={rent} onChange={setRent} symbol={symbol} label="Rent amount" />}
            <p>You can edit rent or add other bills later in Bills.</p>
          </>}
          {step === 3 && <>
            <div className="review">
              <button type="button" disabled={busy || !!incomplete} onClick={() => move(0)}>{name.trim()} · {currency}<ChevronRight size={17} /></button>
              <button type="button" disabled={busy || !!incomplete} onClick={() => move(1)}>People ({roster.length})<ChevronRight size={17} /></button>
              {roster.map(p => <div key={p.name} className="row"><Face index={p.face} />{p.name}</div>)}
              {!roster.length && <p>Add people later from your group.</p>}
              <button type="button" disabled={busy || !!incomplete} onClick={() => move(2)}>
                {includeRent ? 'Monthly rent' : 'No bills'}<ChevronRight size={17} />
              </button>
              {includeRent && <div className="between">Rent<strong>{rent.variable ? 'Variable' : money(symbol, Number(rent.amount))}</strong></div>}
            </div>
          </>}
        </div>
        {error && <p role="alert" className="danger">{error}</p>}
        <div className="wizard-actions">
          {incomplete ? <button className="btn-primary" type="button" onClick={() => incomplete === 'owner' ? onClose() : openGroup(incomplete)}>
            {incomplete === 'owner' ? 'Close' : 'Open group'}
          </button> : <>
            {step > 0 && <button type="button" className="btn-secondary" disabled={busy} onClick={() => move(step - 1)}><ChevronLeft size={16} />Back</button>}
            <button className="btn-primary" type="submit" disabled={busy || !name.trim() || (step === 1 && duplicate)}>
              {busy ? <Busy>{stage}</Busy> : step === 3 ? 'Create group' : step === 1 && !roster.length ? 'Add people later' : step === 2 ? 'Review' : 'Continue'}
              {step === 3 ? <Check size={18} /> : <ChevronRight size={17} />}
            </button>
          </>}
        </div>
      </form>
    </>}
  </Sheet>;
}
