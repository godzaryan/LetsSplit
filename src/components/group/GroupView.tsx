'use client';

import dynamic from 'next/dynamic';
import { Busy, DialogLoader } from '../ui/Brand';
import { createClient } from '@/lib/supabase/client';
import { useState, useMemo, useEffect } from 'react';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import ConfirmDialog from '../ui/ConfirmDialog';
import ExpenseCard from './ExpenseCard';
import GroupInsights, { type Activity } from './GroupInsights';
import BalanceSummary from './BalanceSummary';
import MonthlyFixedExpenses from './MonthlyFixedExpenses';
import { portraitIndex } from '@/lib/portraits';
import { Brand, ProfileButton, useWorkspace } from '../dashboard/DashboardShell';
import { Face, FacePicker, portraitCount, rememberPortrait, readPortrait } from '../ui/Faces';
import Sheet from '../ui/Sheet';
import Link from '@/components/ui/ProgressLink';
import { useSearchParams } from 'next/navigation';
import { money, symbolFor, isTrackingTemplate } from '@/lib/display';
import { PeopleIcon, ReceiptIcon, CalendarIcon, HouseIcon } from '../ui/Icons';
import { Plus, SlidersHorizontal, ArrowUpRight, ArrowRight, ChevronRight, ChevronDown,
  Settings, History, Download, Search, Rows2, Rows3, LogIn, UserRound, Scale, UserPlus, ChevronLeft } from 'lucide-react';
import { exportToCSV } from '@/lib/export';

const AddExpenseModal = dynamic(() => import('./AddExpenseModal'), { loading: DialogLoader });
const ManageRecurringExpensesModal = dynamic(() => import('./ManageRecurringExpensesModal'), { loading: DialogLoader });
const SettleUpModal = dynamic(() => import('./SettleUpModal'), { loading: DialogLoader });
const AuditLogViewer = dynamic(() => import('./AuditLogViewer'), { loading: () => <Busy>Loading activity…</Busy> });
const MembersPanel = dynamic(() => import('./MembersPanel'), { loading: () => <Busy>Loading members…</Busy> });

interface GroupViewProps {
  group: any;
  members: any[];
  expenses: any[];
  settlements: any[];
  currentUserId: string;
  currentMemberId: string;
  currentRole: string;
  recurringExpenses?: any[];
  billsUnavailable: boolean;
  activity: Activity[] | null;
}

export default function GroupView({
  group,
  members: accessRows,
  expenses,
  settlements,
  currentUserId,
  currentMemberId,
  currentRole,
  recurringExpenses: templates = [],
  billsUnavailable,
  activity,
}: GroupViewProps) {
  const workspace = useWorkspace();
  const query = useSearchParams();
  const [activeTab, setActiveTab] = useState(query.get('tab') === 'bills' ? 'bills' : query.get('tab') === 'audit' ? 'audit' : 'people');
  const [menu, setMenu] = useState(false);
  const [personId, setPersonId] = useState('');
  const [portrait, setPortrait] = useState<number | null>(null);
  const [editor, setEditor] = useState('');
  const recurringExpenses = templates.filter(t => !isTrackingTemplate(t.name));
  const [showManageRecurring, setShowManageRecurring] = useState(false);
  const [recurringToPay, setRecurringToPay] = useState<{template: any, cycleDateStr: string, paid: number} | null>(null);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseNotice, setExpenseNotice] = useState('');
  useEffect(() => {
    if (!expenseNotice) return;
    const timer = setTimeout(() => setExpenseNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [expenseNotice]);
  const [showSettleUp, setShowSettleUp] = useState(false);
  const [expenseToEdit, setExpenseToEdit] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<string | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  
  // Advanced Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [labelFilter, setLabelFilter] = useState('All');
  const [memberFilter, setMemberFilter] = useState('All');
  const [timeFilter, setTimeFilter] = useState('This Month');
  const [sortBy, setSortBy] = useState('date-desc');
  const [viewMode, setViewMode] = useState<'comfortable' | 'compact'>('comfortable');

  const PREFS_KEY = `letssplit_prefs_${group.id}`;

  // Only the layout persists. Each visit to Expenses starts with the same filters.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) {
        const p = JSON.parse(saved);
        if (p.viewMode) setViewMode(p.viewMode);
      }
    } catch (e) {}
  }, [PREFS_KEY]);

  useEffect(() => {
    const prefs = { viewMode };
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* Storage is optional. */ }
  }, [viewMode, PREFS_KEY]);

  const router = useProgressRouter();
  const supabase = createClient();

  const handleDeleteExpense = (expenseId: string) => {
    setExpenseToDelete(expenseId);
  };

  const executeDeleteExpense = async () => {
    if (!expenseToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('expenses').delete().eq('id', expenseToDelete);
      if (error) throw error;
      setExpenseToDelete(null);
      router.refresh();
    } catch (err: any) {
      setExpenseToDelete(null);
      setErrorAlert(err.message || 'Failed to delete expense');
    } finally {
      setIsDeleting(false);
    }
  };

  const currencySymbol = symbolFor(group.currency);
  const format = (v: number) => money(currencySymbol, v);
  const members = useMemo(() => {
    const roster = accessRows.filter(m => m.status === 'approved' && m.roster_state !== 'access');
    // Sort a copy for portraits. Ledger order determines where split rounding goes.
    const ordered = [...roster].sort((a,b) => (a.joined_at ?? '').localeCompare(b.joined_at ?? '') || a.id.localeCompare(b.id));
    const positions = new Map(ordered.map((m,i) => [m.id, i % portraitCount]));
    return roster.map(m => ({...m, faceIndex: portraitIndex(m.users?.avatar_url) ?? positions.get(m.id)!, faceKey: `${currentUserId}.${m.id}`}));
  }, [accessRows, currentUserId]);
  // Get member name helper
  const getMemberName = (memberId: string): string => {
    const member = members.find((m: any) => m.id === memberId);
    if (!member) return 'Unknown';
    if (member.roster_name) return member.roster_name;
    return member.users?.display_name || member.users?.email?.split('@')[0] || 'Unknown';
  };

  // Calculate net balances
  const approvedMembers = members.filter(m => m.roster_state !== 'archived');

  function openNewExpense() {
    if (!approvedMembers.length) {
      setEditor('new');
      changeTab('members');
      return;
    }
    setExpenseToEdit(null);
    setShowAddExpense(true);
  }

  const netBalances = useMemo(() => {
    const balances: Record<string, number> = {};

    // Initialize all members with 0
    members.forEach((m: any) => {
      balances[m.id] = 0;
    });

    // Process expenses
    expenses.forEach((expense: any) => {
      // Add what payers paid
      expense.expense_payers?.forEach((p: any) => {
        if (balances[p.member_id] !== undefined) {
          balances[p.member_id] += Number(p.amount_paid);
        }
      });

      // Subtract what each person owes
      expense.expense_splits?.forEach((s: any) => {
        if (balances[s.member_id] !== undefined) {
          balances[s.member_id] -= Number(s.amount_owed);
        }
      });
    });

    // Process settlements
    settlements.forEach((s: any) => {
      const amount = Number(s.amount);
      if (balances[s.from_member] !== undefined) {
        balances[s.from_member] += amount;
      }
      if (balances[s.to_member] !== undefined) {
        balances[s.to_member] -= amount;
      }
    });

    return balances;
  }, [expenses, settlements, members]);

  // Simplified debts (greedy algorithm)
  const simplifiedDebts = useMemo(() => {
    const debtors: { id: string; amount: number }[] = [];
    const creditors: { id: string; amount: number }[] = [];

    Object.entries(netBalances).forEach(([memberId, balance]) => {
      if (balance < -0.01) {
        debtors.push({ id: memberId, amount: Math.abs(balance) });
      } else if (balance > 0.01) {
        creditors.push({ id: memberId, amount: balance });
      }
    });

    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const transactions: { from: string; to: string; amount: number }[] = [];
    let i = 0, j = 0;

    while (i < debtors.length && j < creditors.length) {
      const amount = Math.min(debtors[i].amount, creditors[j].amount);
      if (amount > 0.01) {
        transactions.push({
          from: debtors[i].id,
          to: creditors[j].id,
          amount: Math.round(amount * 100) / 100,
        });
      }
      debtors[i].amount -= amount;
      creditors[j].amount -= amount;
      if (debtors[i].amount < 0.01) i++;
      if (creditors[j].amount < 0.01) j++;
    }

    return transactions;
  }, [netBalances]);

  // Stats
  // Bill payments are financial entries, but their history lives on the Bills tab.
  const regularExpenses = expenses.filter(expense => !expense.recurring_expense_id);
  const totalExpenses = expenses.reduce((sum: number, e: any) => sum + Number(e.total_amount), 0);
  const tabs = [
    {key: 'people', label: 'People', Icon: PeopleIcon},
    {key: 'expenses', label: 'Expenses', Icon: ReceiptIcon},
    {key: 'bills', label: 'Bills', Icon: CalendarIcon},
  ];
  let processedExpenses = [...regularExpenses];
  
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    processedExpenses = processedExpenses.filter(e => 
      e.description?.toLowerCase().includes(q) || 
      e.category?.toLowerCase().includes(q)
    );
  }
  
  if (labelFilter !== 'All') {
    processedExpenses = processedExpenses.filter(e => e.labels && e.labels.includes(labelFilter));
  }
  
  if (memberFilter !== 'All') {
    processedExpenses = processedExpenses.filter(e => {
      const paidBy = e.expense_payers?.some((p: any) => p.member_id === memberFilter);
      const owes = e.expense_splits?.some((s: any) => s.member_id === memberFilter && s.amount_owed > 0);
      return paidBy || owes;
    });
  }

  if (timeFilter !== 'All Time') {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    processedExpenses = processedExpenses.filter(e => {
      const [yyyy, mm, dd] = e.date.split('-').map(Number);
      const expDate = new Date(yyyy, mm - 1, dd);
      const expYear = expDate.getFullYear();
      const expMonth = expDate.getMonth();
      
      if (timeFilter === 'This Month') {
        return expYear === currentYear && expMonth === currentMonth;
      } else if (timeFilter === 'Previous Month') {
        const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
        const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;
        return expYear === prevYear && expMonth === prevMonth;
      } else if (timeFilter === 'Last 4 months') {
        const fourMonthsAgo = new Date(currentYear, currentMonth - 3, 1);
        return expDate >= fourMonthsAgo;
      } else if (timeFilter === 'Last 6 Months') {
        const sixMonthsAgo = new Date(currentYear, currentMonth - 5, 1);
        return expDate >= sixMonthsAgo;
      } else if (timeFilter === 'Last 12 months') {
        const twelveMonthsAgo = new Date(currentYear, currentMonth - 11, 1);
        return expDate >= twelveMonthsAgo;
      }
      return true;
    });
  }

  processedExpenses.sort((a, b) => {
    if (sortBy === 'date-desc') return new Date(b.date).getTime() - new Date(a.date).getTime();
    if (sortBy === 'date-asc') return new Date(a.date).getTime() - new Date(b.date).getTime();
    if (sortBy === 'created-desc') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (sortBy === 'created-asc') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (sortBy === 'amount-desc') return b.total_amount - a.total_amount;
    if (sortBy === 'amount-asc') return a.total_amount - b.total_amount;
    return 0;
  });

  const handleExport = () => {
    exportToCSV(expenses, settlements, members, group.name, currencySymbol, getMemberName);
  };

  const totals = useMemo(() => {
    const map = new Map<string, {paid: number; share: number}>();
    for (const m of members) map.set(m.id, {paid:0, share:0});
    for (const e of expenses) {
      for (const payer of e.expense_payers ?? []) {
        const row = map.get(payer.member_id);
        if (row) row.paid += Number(payer.amount_paid);
      }
      for (const split of e.expense_splits ?? []) {
        const row = map.get(split.member_id);
        if (row) row.share += Number(split.amount_owed);
      }
    }
    return map;
  }, [members, expenses]);
  const selected = members.find(m => m.id === personId);
  const pending = currentRole === 'owner' || currentRole === 'admin' ? accessRows.filter(m => m.status === 'pending').length : 0;
  const archived = members.filter(m => m.roster_state === 'archived');
  const outstanding = simplifiedDebts.reduce((sum, debt) => sum + debt.amount, 0);

  function changeTab(tab: string) {
    setMenu(false);
    setPersonId('');
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (tab === 'bills' || tab === 'audit') url.searchParams.set('tab', tab);
    else url.searchParams.delete('tab');
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
    window.scrollTo(0, 0);
  }

  function showExpenses(id = 'All') {
    setMemberFilter(id);
    setLabelFilter('All');
    setTimeFilter('This Month');
    setSortBy('date-desc');
    setSearchQuery('');
    changeTab('expenses');
  }

  function avatar(id: string, large = false) {
    const m = members.find(m => m.id === id);
    return m && <Face index={m.faceIndex} storageKey={m.faceKey} large={large} />;
  }

  function delta(id: string) {
    const net = netBalances[id];
    return <span className={`delta ${net > 0.01 ? 'positive' : net < -0.01 ? 'danger' : ''}`}>
      {Math.abs(net) <= 0.01 ? 'Settled up' : <>{net > 0 ? 'Gets back' : 'Owes'} <strong>{format(Math.abs(net))}</strong></>}
    </span>;
  }

  function figures(id: string) {
    const {paid, share} = totals.get(id)!;
    return <span className="values">
      <span><small>Paid</small><b>{format(paid)}</b></span>
      <span><small>Share</small><b>{format(share)}</b></span>
    </span>;
  }

  function expenseRows(rows: typeof expenses) {
    return rows.map(e => <ExpenseCard key={e.id} expense={e} group={group} members={members}
      currencySymbol={currencySymbol} getMemberName={getMemberName} currentMemberId={currentMemberId}
      currentRole={currentRole} viewMode={activeTab === 'people' ? 'comfortable' : viewMode}
      onEdit={value => { setExpenseToEdit(value); setShowAddExpense(true); }}
      onDelete={handleDeleteExpense} />);
  }

  const panels: Record<string,string> = {members:'Manage people', audit:'Group activity', settings:'Group settings', balances:'All balances'};
  const filters = [
    {label:'Label', value:labelFilter, set:setLabelFilter, options:[['All','All labels'], ...(group.labels || []).map((l: string) => [l,l])]},
    {label:'Member', value:memberFilter, set:setMemberFilter, options:[['All','Any member'], ...members.map(m => [m.id,getMemberName(m.id)])]},
    {label:'Time range', value:timeFilter, set:setTimeFilter,
      options:['All Time', 'This Month', 'Previous Month', 'Last 4 months', 'Last 6 Months', 'Last 12 months'].map(label => [label,label])},
    {label:'Order', value:sortBy, set:setSortBy, options:[['date-desc','Newest first'],['date-asc','Oldest first'],
      ['created-desc','Recently added'],['created-asc','First added'],['amount-desc','Highest amount'],['amount-asc','Lowest amount']]},
  ];

  return (
    <div className="workspace group-workspace">
      <header className="main-header">
        <Brand />
        <nav className="tabs" aria-label="Group">
          {tabs.map(({label, key, Icon}) => <button key={key} aria-pressed={activeTab === key} onClick={() => key === 'expenses' ? showExpenses() : changeTab(key)}>
            <Icon size={19} />{label}
          </button>)}
        </nav>
        <div className="row group-actions">
          {activeTab === 'bills' && !billsUnavailable && currentRole === 'owner'
            ? <button className="btn-primary add" onClick={() => setShowManageRecurring(true)}><SlidersHorizontal size={17} />Manage bills</button>
            : <button className="btn-primary add" onClick={openNewExpense}><Plus size={18} />{approvedMembers.length ? 'Add expense' : 'Add person'}</button>}
          <ProfileButton compact />
        </div>
      </header>

      <main>
        <div className="group-heading between">
          <div>
            <h1><button className="group-name" onClick={() => setMenu(true)} aria-label={group.name + ' · Group menu'} aria-haspopup="dialog">
              <span>{group.name}</span><ChevronDown />
            </button></h1>
            <button className="member-count" onClick={() => { setEditor(''); changeTab('members'); }}>
              {approvedMembers.length} {approvedMembers.length === 1 ? 'member' : 'members'} · {regularExpenses.length} {regularExpenses.length === 1 ? 'expense' : 'expenses'}
            </button>
          </div>
          <div className="spend"><small>Group spend</small><strong>{format(totalExpenses)}</strong></div>
        </div>

        {!!panels[activeTab] && <div className="panel-title row">
          <button className="round" onClick={() => changeTab('people')} aria-label="Back to people"><ChevronLeft /></button>
          <h2>{panels[activeTab]}</h2>
        </div>}

        {activeTab === 'people' && <div className="animate-fade-in">
          {pending > 0 && <button className="card pending between" onClick={() => { setEditor(''); changeTab('members'); }}>
            {pending} pending {pending === 1 ? 'request' : 'requests'}<span className="row">Review<ChevronRight size={15} /></span>
          </button>}
          {approvedMembers.length ? <div className="gallery">
            {approvedMembers.map(m => <button key={m.id} className="person-card" onClick={() => { setPortrait(null); setPersonId(m.id); }}>
              {avatar(m.id,true)}
              <span className="look"><ArrowUpRight size={17} /></span>
              <span className="person-detail">
                <strong>{getMemberName(m.id)}</strong>
                {delta(m.id)}
                {figures(m.id)}
              </span>
            </button>)}
          </div> : <div className="welcome card">
            <div className="welcome-faces">{[0,1,2,3].map(i => <Face key={i} index={i} large />)}</div>
            <h2>Who’s splitting?</h2>
            <p>Add people for expenses. Invite others to manage this group with a code.</p>
            <div className="row"><button className="btn-primary" onClick={openNewExpense}>Add person</button>
              <button className="btn-secondary" onClick={() => changeTab('settings')}>Invite code</button></div>
          </div>}

          {members.length > 0 && <div className="settle-strip card">
            <div><h2>Settle up</h2><small>{outstanding ? format(outstanding) + ' outstanding' : 'All settled'}</small></div>
            {simplifiedDebts.slice(0,3).map(debt => <button className="debt" key={debt.from + debt.to} onClick={() => setShowSettleUp(true)}>
              <span className="pair">{avatar(debt.from)}<ArrowRight size={16} />{avatar(debt.to)}</span>
              <span><strong>{format(debt.amount)}</strong><small>{getMemberName(debt.from)} to {getMemberName(debt.to)}</small></span>
            </button>)}
            <button className="round action" onClick={() => setShowSettleUp(true)} aria-label="Settle up"><ChevronRight size={20} /></button>
          </div>}
          {(archived.length > 0 || simplifiedDebts.length > 3) && <button className="text-link" onClick={() => changeTab('balances')}>
            All balances{archived.length ? ` · ${archived.length} archived` : ''}<ChevronRight size={15} />
          </button>}
          <section className="recent">
            <div className="between"><h2>Recent expenses</h2>
              {regularExpenses.length > 0 && <button className="text-link" onClick={() => showExpenses()}>View all<ChevronRight size={15} /></button>}
            </div>
            {regularExpenses.length ? expenseRows(regularExpenses.slice(0,5)) : <p>Your first shared expense will appear here.</p>}
          </section>
          <div className="actions group-tools">
            <button onClick={() => { setEditor('new'); changeTab('members'); }}><UserPlus size={17} />Add person</button>
            <button onClick={() => { setEditor(''); changeTab('members'); }}><PeopleIcon size={17} />Manage people</button>
            <button onClick={() => changeTab('settings')}><Settings size={17} />Settings & invite</button>
            <button onClick={() => changeTab('audit')}><History size={17} />Activity</button>
          </div>
          <GroupInsights expenses={expenses} bills={billsUnavailable ? null : recurringExpenses} activity={activity}
            symbol={currencySymbol} onBills={() => changeTab('bills')} onActivity={() => changeTab('audit')} />
        </div>}

        {activeTab === 'expenses' && <section className="animate-fade-in">
          <div className="filters card">
            <div className="row">
              <label className="search"><Search size={17} /><input className="input-field" aria-label="Search expenses" type="search"
                placeholder="Search expenses" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} /></label>
              <div className="segments">
                <button aria-label="Comfortable" aria-pressed={viewMode === 'comfortable'} onClick={() => setViewMode('comfortable')}><Rows2 size={18} /></button>
                <button aria-label="Compact" aria-pressed={viewMode === 'compact'} onClick={() => setViewMode('compact')}><Rows3 size={18} /></button>
              </div>
            </div>
            <div className="filter-grid">
              {filters.map(f => <select className="input-field" key={f.label} value={f.value} aria-label={f.label} onChange={e => f.set(e.target.value)}>
                {f.options.map(([v,label]) => <option key={v} value={v}>{label}</option>)}
              </select>)}
            </div>
          </div>
          <div className="between list-total">
            <h2>{processedExpenses.length} {processedExpenses.length === 1 ? 'expense' : 'expenses'}</h2>
            <strong>{format(processedExpenses.reduce((sum,e) => sum + Number(e.total_amount),0))}</strong>
          </div>
          {processedExpenses.length ? expenseRows(processedExpenses) : <div className="card stack">
            <p>{regularExpenses.length ? 'No expenses match your filters.' : 'No expenses yet.'}</p>
            {regularExpenses.length ? timeFilter === 'This Month' && labelFilter === 'All' && memberFilter === 'All' && !searchQuery
              ? <button className="btn-secondary" onClick={() => setTimeFilter('All Time')}>View all time</button>
              : <button className="btn-secondary" onClick={() => showExpenses()}>Clear filters</button>
              : <button className="btn-primary" onClick={openNewExpense}>{approvedMembers.length ? 'Add first expense' : 'Add your first member'}</button>}
          </div>}
        </section>}

        {activeTab === 'bills' && <div className="animate-fade-in">
          {billsUnavailable ? <div className="card stack">
            <p>Couldn’t load this group’s bills.</p>
            {expenseRows(expenses.filter(e => e.recurring_expense_id))}
            <button className="btn-secondary" onClick={() => router.refresh()}>Try again</button>
          </div> : <MonthlyFixedExpenses recurringExpenses={recurringExpenses} getMemberName={getMemberName}
            expenses={expenses} currencySymbol={currencySymbol} currentRole={currentRole}
            renderPayments={expenseRows} onSettleMonth={(expense, cycleDateStr, paid) => {
              if (!approvedMembers.length) return openNewExpense();
              setRecurringToPay({template: expense, cycleDateStr, paid}); setShowAddExpense(true);
            }} />}
        </div>}
        {activeTab === 'members' && <MembersPanel group={group} members={accessRows} roster={members} initialEditor={editor} currentRole={currentRole} />}
        {activeTab === 'audit' && <div className="sub-panel"><AuditLogViewer groupId={group.id} getMemberName={getMemberName} currencySymbol={currencySymbol} /></div>}
        {activeTab === 'settings' && <GroupSettings group={group} currentRole={currentRole} />}
        {activeTab === 'balances' && <div className="card sub-panel">
          <BalanceSummary members={members} netBalances={netBalances} simplifiedDebts={simplifiedDebts} currencySymbol={currencySymbol}
            getMemberName={getMemberName} currentMemberId={currentMemberId} onSettleUp={() => setShowSettleUp(true)} />
        </div>}
      </main>

      {menu && <Sheet title="Group menu" onClose={() => setMenu(false)}>
        <div className="menu">
          <button onClick={() => { setEditor(''); changeTab('members'); }}><PeopleIcon size={18} />Manage people{pending ? ` (${pending} pending)` : ''}</button>
          <button onClick={() => changeTab('settings')}><Settings size={18} />Settings & invite code</button>
          <button onClick={() => changeTab('balances')}><Scale size={18} />All balances</button>
          <button onClick={() => changeTab('audit')}><History size={18} />Activity</button>
          <button onClick={() => { setMenu(false); handleExport(); }}><Download size={18} />Export CSV</button>
          <hr />
          <Link href="/dashboard"><HouseIcon size={18} />My groups</Link>
          {workspace.groups.filter(g => g.id !== group.id && g.status === 'approved').map(g =>
            <Link key={g.id} href={`/dashboard/group/${g.id}`}><ChevronRight size={18} />{g.name}</Link>)}
          <button onClick={() => { setMenu(false); workspace.create(); }}><Plus size={18} />New group</button>
          <button onClick={() => { setMenu(false); workspace.join(); }}><LogIn size={18} />Join group</button>
          <button onClick={() => { setMenu(false); workspace.profile(); }}><UserRound size={18} />My profile</button>
        </div>
      </Sheet>}

      {selected && <Sheet title={getMemberName(selected.id)} onClose={() => setPersonId('')}>
        <div className="stack">
          <div className="row person-summary">
            {portrait === null ? avatar(selected.id) : <Face index={portrait} />}
            <div>{delta(selected.id)}
              <button className="text-link" onClick={() => setPortrait(portrait === null ? readPortrait(selected.faceKey) ?? selected.faceIndex : null)}>
                {portrait === null ? 'Change portrait' : 'Cancel change'}
              </button>
            </div>
          </div>
          {portrait !== null ? <>
            <FacePicker value={portrait} onChange={setPortrait} />
            <button className="btn-primary" onClick={() => {
              if (rememberPortrait(selected.faceKey,portrait)) setPortrait(null);
              else { setPersonId(''); setErrorAlert('Browser storage is unavailable.'); }
            }}>Save on this browser</button>
          </> : <>
            {figures(selected.id)}
            {settlements.filter(s => s.from_member === personId || s.to_member === personId).map(s =>
              <div key={s.id} className="between">
                <span>{getMemberName(s.from_member)} → {getMemberName(s.to_member)}<small>{new Date(s.settled_at).toLocaleDateString('en-GB')}</small></span>
                <strong>{format(Number(s.amount))}</strong>
              </div>)}
            <button className="btn-primary" onClick={() => showExpenses(selected.id)}>View expenses</button>
            <button className="btn-secondary" onClick={() => { setEditor(personId); changeTab('members'); }}>Edit member</button>
          </>}
        </div>
      </Sheet>}

      {expenseNotice && <div className="profile-notice expense-notice" role="status">{expenseNotice}</div>}

      {/* Modals */}
      {showAddExpense && (
        <AddExpenseModal
          groupId={group.id}
          members={members.filter(m => m.roster_state !== 'archived' ||
            [expenseToEdit?.expense_splits, expenseToEdit?.expense_payers]
              .some(rows => rows?.some((row: { member_id: string }) => row.member_id === m.id)))}
          currency={group.currency}
          currencySymbol={currencySymbol}
          currentMemberId={currentMemberId}
          initialData={expenseToEdit}
          groupLabels={Array.from(new Set<string>([
            ...(group.labels || []).filter((l: string) => !isTrackingTemplate(l)),
            ...(expenseToEdit?.labels ?? []),
          ]))}
          linkedBillName={recurringExpenses.find(t => t.id === expenseToEdit?.recurring_expense_id)?.name}
          recurringTemplate={recurringToPay?.template}
          cycleDateStr={recurringToPay?.cycleDateStr}
          paidAlready={recurringToPay?.paid}
          paidCycles={recurringToPay ? expenses.filter(e => e.recurring_expense_id === recurringToPay.template.id)
            .map(e => e.cycle_date) : undefined}
          onSaved={setExpenseNotice}
          onClose={() => {
            setShowAddExpense(false);
            setExpenseToEdit(null);
            setRecurringToPay(null);
            router.refresh();
          }}
        />
      )}
      {showManageRecurring && (
        <ManageRecurringExpensesModal
          group={group}
          members={members}
          currencySymbol={currencySymbol}
          currentMemberId={currentMemberId}
          recurringExpenses={recurringExpenses}
          onClose={() => {
            setShowManageRecurring(false);
            router.refresh();
          }}
        />
      )}
      {showSettleUp && (
        <SettleUpModal
          groupId={group.id}
          members={members}
          simplifiedDebts={simplifiedDebts}
          currencySymbol={currencySymbol}
          getMemberName={getMemberName}
          currentMemberId={currentMemberId}
          groupName={group.name}
          onClose={() => {
            setShowSettleUp(false);
            router.refresh();
          }}
        />
      )}

      {/* Dialogs */}
      <ConfirmDialog
        isOpen={!!expenseToDelete}
        title="Delete Expense"
        message="Are you sure you want to delete this expense? This action cannot be undone."
        confirmText="Delete"
        pending={isDeleting ? 'Deleting expense…' : undefined}
        type="danger"
        onConfirm={executeDeleteExpense}
        onCancel={() => setExpenseToDelete(null)}
      />

      <ConfirmDialog
        isOpen={!!errorAlert}
        title="Error"
        message={errorAlert || ''}
        confirmText="OK"
        isAlert={true}
        onConfirm={() => setErrorAlert(null)}
        onCancel={() => setErrorAlert(null)}
      />
    </div>
  );
}

// Group settings inline component
function GroupSettings({ group, currentRole }: { group: any; currentRole: string }) {
  const [copyState, setCopyState] = useState('');
  const currencySymbol = group.currency === 'INR' ? '₹' : group.currency === 'USD' ? '$' : group.currency === 'EUR' ? '€' : '¤';

  const copyInviteCode = async () => {
    setCopyState('copying');
    try {
      await navigator.clipboard.writeText(group.invite_code);
      setCopyState('copied');
      setTimeout(() => setCopyState(''), 2000);
    } catch {
      setCopyState('blocked');
    }
  };

  return (
    <div className="animate-fade-in sub-panel">
      <div className="card" style={{ marginBottom: '16px' }}>
        <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '16px' }}>Invite Code</h3>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}>
          <div style={{
            flex: 1,
            padding: '14px 18px',
            background: 'var(--bg-secondary)',
            borderRadius: '12px',
            border: '1px solid var(--border-subtle)',
            fontFamily: 'monospace',
            fontSize: '20px',
            fontWeight: 700,
            letterSpacing: '4px',
            textAlign: 'center',
            color: 'var(--accent-primary-light)',
          }}>
            {group.invite_code || 'No invite code'}
          </div>
          <button
            className="btn-secondary"
            disabled={!group.invite_code || copyState === 'copying'}
            onClick={copyInviteCode}
            style={{ whiteSpace: 'nowrap', padding: '14px 20px' }}
          >
            {copyState === 'copying' ? <Busy>Copying…</Busy> : copyState === 'copied' ? 'Copied' : 'Copy'}
          </button>
        </div>
        {copyState === 'blocked' && <p role="status">Select the code above to copy it manually.</p>}
        {group.invite_expires_at && (
          <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '8px' }}>
            Expires: {new Date(group.invite_expires_at).toLocaleDateString()}
          </p>
        )}
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '12px' }}>
          Share this code with friends so they can join your group.
        </p>
      </div>

      <div className="card" style={{ marginBottom: '16px' }}>
        <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '12px' }}>Group Details</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Name</span>
            <p style={{ fontWeight: 500, marginTop: '2px' }}>{group.name}</p>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Currency</span>
            <p style={{ fontWeight: 500, marginTop: '2px' }}>{currencySymbol}</p>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Created</span>
            <p style={{ fontWeight: 500, marginTop: '2px' }}>{new Date(group.created_at).toLocaleDateString()}</p>
          </div>
          {group.description && (
            <div>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Description</span>
              <p style={{ fontWeight: 500, marginTop: '2px' }}>{group.description}</p>
            </div>
          )}
        </div>
      </div>

      {currentRole === 'owner' && (
        <>
          <GroupLabelsEditor group={group} />
          <ExpenseEditingSettings group={group} />
          <DeleteGroupSettings group={group} />
        </>
      )}

      {currentRole !== 'owner' && (
        <div className="card" style={{ borderColor: 'rgba(255,107,107,0.2)' }}>
          <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '8px', color: 'var(--accent-danger)' }}>
            Your Role: {currentRole.charAt(0).toUpperCase() + currentRole.slice(1)}
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
            {currentRole === 'admin'
              ? 'You can manage members and expenses.'
              : 'You can add expenses and view group activity.'}
          </p>
        </div>
      )}
    </div>
  );
}

function GroupLabelsEditor({ group }: { group: any }) {
  const [labelsText, setLabelsText] = useState(group.labels ? group.labels.join(', ') : '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const supabase = createClient();
  const router = useProgressRouter();

  const handleSaveLabels = async () => {
    setIsSaving(true);
    setSaveMessage('');
    
    const labelArray = labelsText
      .split(',')
      .map((l: string) => l.trim())
      .filter((l: string) => l.length > 0);

    try {
      const { error } = await supabase
        .from('groups')
        .update({ labels: labelArray })
        .eq('id', group.id);
      if (error) throw error;
      setSaveMessage('Labels updated!');
      router.refresh();
      setTimeout(() => setSaveMessage(''), 3000);
    } catch {
      setSaveMessage('Error saving labels');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: '16px' }}>
      <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '12px' }}>Group Expense Labels</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px' }}>
        Customize the labels available for tagging expenses in this group (comma separated).
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <input
          type="text"
          className="input-field"
          value={labelsText}
          onChange={(e) => setLabelsText(e.target.value)}
          placeholder="e.g. Rent, Groceries, Trip"
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px' }}>
          {saveMessage && (
            <span style={{ fontSize: '13px', color: saveMessage.includes('Error') ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
              {saveMessage}
            </span>
          )}
          <button
            className="btn-primary"
            onClick={handleSaveLabels}
            disabled={isSaving}
            style={{ padding: '8px 16px', fontSize: '13px' }}
          >
            {isSaving ? <Busy>Saving…</Busy> : 'Save Labels'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ExpenseEditingSettings({ group }: { group: any }) {
  const [allowAny, setAllowAny] = useState(group.allow_any_member_to_edit_expenses || false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const supabase = createClient();
  const router = useProgressRouter();

  const handleToggle = async () => {
    setIsSaving(true);
    setSaveMessage('');
    const newValue = !allowAny;
    
    try {
      const { error } = await supabase
        .from('groups')
        .update({ allow_any_member_to_edit_expenses: newValue })
        .eq('id', group.id);
      if (error) throw error;
      setAllowAny(newValue);
      setSaveMessage('Setting updated!');
      router.refresh();
      setTimeout(() => setSaveMessage(''), 3000);
    } catch {
      setSaveMessage('Error updating setting');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: '16px' }}>
      <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '12px' }}>Expense Edit Permissions</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px' }}>
        By default, only the Creator, Payer, or Admin can edit an expense. You can remove this restriction so anyone in the group can edit any expense.
      </p>
      
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--bg-secondary)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>Allow anyone to edit</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{allowAny ? 'All members can edit any expense' : 'Restricted to Creator/Payer/Admin'}</div>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {saveMessage && (
            <span style={{ fontSize: '12px', color: saveMessage.includes('Error') ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
              {saveMessage}
            </span>
          )}
          {isSaving && <Busy>Saving…</Busy>}
          <button role="switch" aria-label="Allow anyone to edit" aria-checked={allowAny}
            onClick={handleToggle}
            disabled={isSaving}
            style={{
              width: '44px',
              height: '24px',
              borderRadius: '12px',
              background: allowAny ? 'var(--accent-success)' : 'var(--bg-hover)',
              border: 'none',
              cursor: 'pointer',
              position: 'relative',
              transition: 'background 0.2s ease'
            }}
          >
            <div style={{
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: 'white',
              position: 'absolute',
              top: '2px',
              left: allowAny ? '22px' : '2px',
              transition: 'left 0.2s ease'
            }} />
          </button>
        </div>
      </div>
    </div>
  );
}

function DeleteGroupSettings({ group }: { group: any }) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const supabase = createClient();
  const router = useProgressRouter();

  const handleDelete = async () => {
    setIsDeleting(true);
    setErrorMessage('');
    
    try {
      const { error } = await supabase.from('groups').delete().eq('id', group.id);
      if (error) throw error;
      
      // Navigate to dashboard on success
      router.push('/dashboard');
      router.refresh();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to delete group');
      setIsDeleting(false);
      setShowConfirm(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: '16px', borderColor: 'rgba(255,107,107,0.2)' }}>
      <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '12px', color: 'var(--accent-danger)' }}>Delete Group</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px' }}>
        Permanently delete this group and all its data (expenses, members, recurring expenses). This action cannot be undone.
      </p>
      
      {errorMessage && (
        <div style={{ marginBottom: '16px', color: 'var(--accent-danger)', fontSize: '13px' }}>
          {errorMessage}
        </div>
      )}

      <button
        className="btn-primary"
        onClick={() => setShowConfirm(true)}
        style={{ background: 'var(--accent-danger)', padding: '10px 16px', fontSize: '14px', fontWeight: 600 }}
      >
        Delete Group
      </button>

      <ConfirmDialog
        isOpen={showConfirm}
        title="Delete Group"
        message={`Are you sure you want to completely delete "${group.name}"? This will delete all expenses, settlements, and member records forever. This cannot be undone!`}
        confirmText="Yes, Delete Group"
        pending={isDeleting ? 'Deleting group…' : undefined}
        type="danger"
        onConfirm={handleDelete}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}
