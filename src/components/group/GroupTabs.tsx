'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import GlassSurface from '../ui/GlassSurface';
import { PeopleIcon, ReceiptIcon, CalendarIcon } from '../ui/Icons';

interface GroupTabsProps {
  activeTab: string;
  expenseCount: number;
  remainingBills: number | null;
  onSelect: (tab: string) => void;
}

export default function GroupTabs({ activeTab, expenseCount, remainingBills, onSelect }: GroupTabsProps) {
  const tabs = [
    { key: 'people', label: 'People', Icon: PeopleIcon },
    { key: 'expenses', label: 'Expenses', Icon: ReceiptIcon, count: expenseCount,
      detail: `${expenseCount} ${expenseCount === 1 ? 'expense' : 'expenses'} ${activeTab === 'expenses' ? 'shown' : 'this month'}` },
    { key: 'bills', label: 'Bills', Icon: CalendarIcon, count: remainingBills,
      detail: remainingBills === null ? 'Bill count unavailable' : `${remainingBills} ${remainingBills === 1 ? 'bill' : 'bills'} remaining` },
  ];
  const active = tabs.findIndex(tab => tab.key === activeTab);
  const [preview, setPreview] = useState<number | null>(null);
  const selected = preview ?? active;
  const strip = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; start: number; dragging: boolean } | null>(null);
  const suppressClick = useRef(false);

  function start(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return;
    setPreview(index);
    suppressClick.current = false;
    gesture.current = { id: event.pointerId, start: event.clientX, dragging: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    strip.current?.setAttribute('data-held', '');
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    const element = event.currentTarget;
    const rect = element.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    element.style.setProperty('--glint', `${fraction * 100}%`);
    const press = gesture.current;
    if (!press || press.id !== event.pointerId) return;
    if (!press.dragging && Math.abs(event.clientX - press.start) < 6) return;
    press.dragging = true;
    const position = Math.max(0, Math.min(tabs.length - 1, fraction * tabs.length - .5));
    // Track the finger without rendering a new panel for each crossed tab.
    element.setAttribute('data-dragging', '');
    element.style.setProperty('--drag-x', `${position * 100}%`);
    setPreview(Math.round(position));
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const press = gesture.current;
    if (!press || press.id !== event.pointerId) return;
    gesture.current = null;
    const element = event.currentTarget;
    element.removeAttribute('data-held');
    element.removeAttribute('data-dragging');
    element.style.removeProperty('--drag-x');
    element.style.removeProperty('--glint');
    setPreview(null);
    // A captured drag can also fire click on the button where it started.
    const rect = element.getBoundingClientRect();
    const inside = event.clientY >= rect.top && event.clientY <= rect.bottom
      && event.clientX >= rect.left && event.clientX < rect.right;
    suppressClick.current = press.dragging || event.type !== 'pointerup' || !inside;
    if (!press.dragging || event.type !== 'pointerup' || !inside) return;
    const index = Math.floor((event.clientX - rect.left) / rect.width * tabs.length);
    if (tabs[index] && index !== active) {
      element.querySelectorAll('button')[index].focus({ preventScroll: true });
      onSelect(tabs[index].key);
    }
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const next = { ArrowLeft: index ? index - 1 : last, ArrowRight: index === last ? 0 : index + 1,
      Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    strip.current?.querySelectorAll('button')[next].focus({ preventScroll: true });
    if (next !== active) onSelect(tabs[next].key);
  }

  return <nav className="tabs" aria-label="Group">
    <GlassSurface className="tab-tray" />
    <div className="tab-strip" ref={strip} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={finish} onLostPointerCapture={finish}
      onPointerLeave={event => { if (!gesture.current) event.currentTarget.style.removeProperty('--glint'); }}>
      <span className="tab-lens" aria-hidden="true"
        style={{ transform: `translate3d(var(--drag-x, ${Math.max(selected, 0) * 100}%), 0, 0)`, opacity: selected < 0 ? 0 : 1 }}>
        <GlassSurface className="tab-selection" />
      </span>
      {tabs.map(({ label, key, Icon, count, detail }, index) => <button type="button" key={key} aria-label={label}
        aria-pressed={activeTab === key} aria-describedby={detail ? `${key}-count` : undefined}
        data-selected={index === selected} onPointerDown={event => start(event, index)} onKeyDown={event => navigate(event, index)}
        onClick={event => { if (!event.detail || !suppressClick.current) onSelect(key); }}>
        <Icon size={20} />
        <span>{label}</span>
        {count !== undefined && <span className="tab-count" aria-hidden="true">{count ?? '—'}</span>}
        {detail && <span id={`${key}-count`} hidden>{detail}</span>}
      </button>)}
    </div>
  </nav>;
}
