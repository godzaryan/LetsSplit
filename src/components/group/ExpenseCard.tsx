'use client';

import { useState } from 'react';
import { money } from '@/lib/display';
import { Face } from '../ui/Faces';
import { Paperclip, Pencil, Trash2, ChevronRight } from 'lucide-react';
import { BasketIcon, PowerIcon, HouseIcon, DiningIcon, ReceiptIcon, TravelIcon } from '../ui/Icons';

interface ExpenseCardProps {
  expense: any;
  group?: any;
  members: any[];
  currencySymbol: string;
  getMemberName: (id: string) => string;
  currentMemberId: string;
  currentRole: string;
  onEdit?: (expense: any) => void;
  onDelete?: (expenseId: string) => void;
  viewMode?: 'comfortable' | 'compact';
}

export default function ExpenseCard({
  expense,
  group,
  members,
  currencySymbol,
  getMemberName,
  currentMemberId,
  currentRole,
  onEdit,
  onDelete,
  viewMode = 'comfortable',
}: ExpenseCardProps) {
  const [expanded, setExpanded] = useState(false);

  const payers = expense.expense_payers || [];
  const splits = expense.expense_splits || [];
  
  let payerDisplay = 'Someone';
  if (payers.length === 1) {
    payerDisplay = getMemberName(payers[0].member_id);
  } else if (payers.length === 2) {
    // Two names usually fit well enough and are nice to see
    payerDisplay = `${getMemberName(payers[0].member_id)} & ${getMemberName(payers[1].member_id)}`;
  } else if (payers.length > 2) {
    // 3 or more gets truncated
    payerDisplay = `${getMemberName(payers[0].member_id)} + ${payers.length - 1} others`;
  }

  const splitTypeLabels: Record<string, string> = {
    equal: 'Equal',
    exact: 'Exact',
    percentage: 'Percentage',
    shares: 'Shares',
    itemized: 'Itemized',
  };

  const isPayer = payers.some((p: any) => p.member_id === currentMemberId);
  const canModify = 
    group?.allow_any_member_to_edit_expenses ||
    currentRole === 'owner' || 
    currentRole === 'admin' || 
    expense.created_by === currentMemberId ||
    isPayer;

  const category = [expense.description, ...expense.labels ?? []].join(' ').toLowerCase();
  const Icon = /grocer|market/.test(category) ? BasketIcon : /rent|house/.test(category) ? HouseIcon :
    /food|dinner|lunch|restaurant/.test(category) ? DiningIcon : /electric|utilities|wifi/.test(category) ? PowerIcon :
    /trip|travel|flight/.test(category) ? TravelIcon : ReceiptIcon;
  const date = new Date(expense.date + 'T00:00:00');
  const person = (id: string) => {
    const member = members.find(m => m.id === id);
    return <span className="row">{member && <Face index={member.faceIndex} storageKey={member.faceKey} />}{getMemberName(id)}</span>;
  };
  return <article className={`entry ${expanded ? 'expanded' : ''} ${viewMode}`}>
    <button className="entry-line" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <span className={`entry-icon ${Icon === BasketIcon ? 'mint' : Icon === DiningIcon ? 'peach' : Icon === HouseIcon ? 'blue' : ''}`}><Icon size={19} /></span>
      <span className="entry-text">
        <strong>{expense.description}{expense.receipt_url && <Paperclip size={13} />}</strong>
        <small>{payerDisplay} paid · {date.toLocaleDateString('en-GB', {day:'numeric',month:'short',year:expanded ? 'numeric' : undefined})}</small>
      </span>
      <strong>{money(currencySymbol, Number(expense.total_amount))}</strong>
      <ChevronRight size={16} />
    </button>
    {expanded && <div className="entry-details">
      <div><h3>Paid by</h3>
        {payers.map((p: {member_id: string; amount_paid: number}) => <div className="between" key={p.member_id}>
          {person(p.member_id)}<b>{money(currencySymbol, Number(p.amount_paid))}</b>
        </div>)}
      </div>
      <div><h3>{splitTypeLabels[expense.split_type] || expense.split_type} split</h3>
        {splits.map((s: {member_id: string; amount_owed: number; percentage?: number; shares?: number}) => <div className="between" key={s.member_id}>
          {person(s.member_id)}<b>
            {expense.split_type === 'percentage' && `${s.percentage}% · `}
            {expense.split_type === 'shares' && `${s.shares} shares · `}
            {money(currencySymbol, Number(s.amount_owed))}
          </b>
        </div>)}
      </div>
      <div className="actions">
        {expense.labels?.map((label: string) => <span className="tag" key={label}>{label}</span>)}
        {expense.receipt_url && <a className="btn-secondary" href={`/api/receipts/${expense.id}`} rel="noopener noreferrer" target="_blank"><Paperclip size={15} />Receipt</a>}
        {canModify && onEdit && <button className="btn-secondary" onClick={() => onEdit(expense)}><Pencil size={15} />Edit</button>}
        {canModify && onDelete && <button className="btn-secondary danger" onClick={() => onDelete(expense.id)}><Trash2 size={15} />Delete</button>}
      </div>
    </div>}
  </article>;
}
