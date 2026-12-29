'use client';

import dynamic from 'next/dynamic';
import { Busy, DialogLoader } from '../ui/Brand';
import { createClient } from '@/lib/supabase/client';
import { useState, useMemo, useEffect, useSyncExternalStore } from 'react';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import ConfirmDialog from '../ui/ConfirmDialog';
import ExpenseCard from './ExpenseCard';
import GroupInsights from './GroupInsights';
import BalanceSummary from './BalanceSummary';
import MonthlyFixedExpenses from './MonthlyFixedExpenses';
import GroupTabs from './GroupTabs';
import { portraitIndex } from '@/lib/portraits';
import { Brand, ProfileButton, useWorkspace } from '../dashboard/DashboardShell';
import { Face, FacePicker, portraitCount, rememberPortrait, readPortrait } from '../ui/Faces';
import Sheet from '../ui/Sheet';
import Link from '@/components/ui/ProgressLink';
import { useSearchParams } from 'next/navigation';
import { createBillCalendar, monthKey, type Bill } from '@/lib/bills';
import { memberTotals } from '@/lib/spending';
import { errorMessage, money, symbolFor } from '@/lib/display';
import { memberBalances, type Expense, type Group, type Membership, type Settlement } from '@/lib/ledger';
import { PeopleIcon, HouseIcon } from '../ui/Icons';
import { Plus, SlidersHorizontal, ArrowUpRight, ChevronRight, ChevronDown,
  Settings, History, Download, Search, Rows2, Rows3, LogIn, UserRound, Scale, ChevronLeft } from 'lucide-react';
import { exportToCSV } from '@/lib/export';

const AddExpenseModal = dynamic(() => import('./AddExpenseModal'), { loading: DialogLoader });
const ManageRecurringExpensesModal = dynamic(() => import('./ManageRecurringExpensesModal'), { loading: DialogLoader });
const SettleUpModal = dynamic(() => import('./SettleUpModal'), { loading: DialogLoader });
const AuditLogViewer = dynamic(() => import('./AuditLogViewer'), { loading: () => <Busy>Loading activity…</Busy> });
const GroupSettings = dynamic(() => import('./GroupSettings'), { loading: () => <Busy>Loading settings…</Busy> });
const MembersPanel = dynamic(() => import('./MembersPanel'), { loading: () => <Busy>Loading members…</Busy> });

type Layout = 'comfortable' | 'compact';

function subscribeToPreferences(listener: () => void) {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

function useExpenseLayout(groupId: string) {
  const key = `letssplit_prefs_${groupId}`;
  const [choice, setChoice] = useState<Layout>();
  const saved = useSyncExternalStore<Layout>(subscribeToPreferences, () => {
    try {
      const prefs = JSON.parse(localStorage.getItem(key) || '{}');
      return prefs.viewMode === 'compact' ? 'compact' : 'comfortable';
    } catch { return 'comfortable'; }
  }, () => 'comfortable');
  function choose(viewMode: Layout) {
    setChoice(viewMode);
    try { localStorage.setItem(key, JSON.stringify({ viewMode })); } catch { /* Keep the in-memory choice. */ }
  }
  return [choice ?? saved, choose] as const;
}

interface GroupViewProps {
  group: Group;
  members: Membership[];
  expenses: Expense[];
  settlements: Settlement[];
  currentUserId: string;
  currentMemberId: string;
  currentRole: string;
  recurringExpenses?: Bill[];
  billsUnavailable: boolean;
}

export default function GroupView({
  group,
  members: accessRows,
  expenses,
  settlements,
  currentUserId,
  currentMemberId,
  currentRole,
  recurringExpenses = [],
  billsUnavailable,
}: GroupViewProps) {
  const workspace = useWorkspace();
  const query = useSearchParams();
  const [activeTab, setActiveTab] = useState(query.get('tab') === 'bills' ? 'bills' : query.get('tab') === 'audit' ? 'audit' : 'people');
  const [menu, setMenu] = useState(false);
  const [personId, setPersonId] = useState('');
  const [portrait, setPortrait] = useState<number | null>(null);
  const [editor, setEditor] = useState('');
  const thisMonth = monthKey(new Date());
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const billMonth = selectedMonth ?? thisMonth;
  const getBillMonth = useMemo(() => createBillCalendar(recurringExpenses, expenses), [recurringExpenses, expenses]);
  const [showManageRecurring, setShowManageRecurring] = useState(false);
  const [recurringToPay, setRecurringToPay] = useState<{template: Bill, cycleDateStr: string, paid: number} | null>(null);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseNotice, setExpenseNotice] = useState('');
  useEffect(() => {
    if (!expenseNotice) return;
    const timer = setTimeout(() => setExpenseNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [expenseNotice]);
  const [showSettleUp, setShowSettleUp] = useState(false);
  const [expenseToEdit, setExpenseToEdit] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<string | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [labelFilter, setLabelFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('All');
  const [timeFilter, setTimeFilter] = useState('This Month');
  const [sortBy, setSortBy] = useState('date-desc');
  const [viewMode, setViewMode] = useExpenseLayout(group.id);

  const router = useProgressRouter();
  const supabase = createClient();

  const executeDeleteExpense = async () => {
    if (!expenseToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('expenses').delete().eq('id', expenseToDelete);
      if (error) throw error;
      setExpenseToDelete(null);
      router.refresh();
    } catch (err) {
      setExpenseToDelete(null);
      setErrorAlert(errorMessage(err, 'Failed to delete expense'));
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
  const names = new Map(members.map(m => [m.id, m.roster_name]));
  const getMemberName = (id: string) => names.get(id) ?? 'Unknown';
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

  const netBalances = useMemo(() => memberBalances(members, expenses, settlements), [members, expenses, settlements]);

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

  // Bill payments are financial entries, but their history lives on the Bills tab.
  const regularExpenses = expenses.filter(expense => !expense.recurring_expense_id);
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.total_amount), 0);
  const queryText = searchQuery.trim().toLowerCase();
  const now = new Date();
  const monthOffset = (offset: number) => monthKey(new Date(now.getFullYear(), now.getMonth() + offset, 1));
  const recentMonths: Record<string, number> = { 'Last 4 months': 4, 'Last 6 Months': 6, 'Last 12 months': 12 };
  const since = recentMonths[timeFilter] ? monthOffset(1 - recentMonths[timeFilter]) : '';
  const exactMonth = timeFilter === 'This Month' ? thisMonth : timeFilter === 'Previous Month' ? monthOffset(-1) : '';
  const processedExpenses = regularExpenses.filter(expense => {
    if (exactMonth && !expense.date.startsWith(exactMonth)) return false;
    if (since && expense.date < since) return false;
    if (labelFilter && !expense.labels?.includes(labelFilter)) return false;
    if (queryText && !expense.description?.toLowerCase().includes(queryText) &&
      !expense.labels?.some(label => label.toLowerCase().includes(queryText))) return false;
    return memberFilter === 'All' || expense.expense_payers?.some(p => p.member_id === memberFilter) ||
      expense.expense_splits?.some(s => s.member_id === memberFilter && s.amount_owed > 0);
  });

  processedExpenses.sort((a, b) => {
    if (sortBy === 'date-desc') return new Date(b.date).getTime() - new Date(a.date).getTime();
    if (sortBy === 'date-asc') return new Date(a.date).getTime() - new Date(b.date).getTime();
    if (sortBy === 'created-desc') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (sortBy === 'created-asc') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (sortBy === 'amount-desc') return b.total_amount - a.total_amount;
    if (sortBy === 'amount-asc') return a.total_amount - b.total_amount;
    return 0;
  });

  // Outside Expenses, show what opening its default This Month view will display.
  const expenseCount = activeTab === 'expenses' ? processedExpenses.length
    : regularExpenses.filter(expense => expense.date.startsWith(thisMonth)).length;
  const remainingBills = billsUnavailable ? null : getBillMonth(billMonth).left;

  const handleExport = () => {
    exportToCSV(expenses, settlements, members, group.name, currencySymbol, getMemberName, netBalances);
  };

  const totals = useMemo(() => memberTotals(members, expenses), [members, expenses]);
  const selected = members.find(m => m.id === personId);
  const pending = currentRole === 'owner' || currentRole === 'admin' ? accessRows.filter(m => m.status === 'pending').length : 0;

  function changeTab(tab: string) {
    setMenu(false);
    setPersonId('');
    if (tab !== 'bills') setSelectedMonth(null);
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (tab === 'bills' || tab === 'audit') url.searchParams.set('tab', tab);
    else url.searchParams.delete('tab');
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
    window.scrollTo(0, 0);
  }

  function showExpenses(id = 'All') {
    setMemberFilter(id);
    setLabelFilter('');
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
      currentRole={currentRole} viewMode={viewMode}
      onEdit={value => { setExpenseToEdit(value); setShowAddExpense(true); }}
      onDelete={setExpenseToDelete} />);
  }

  const panels: Record<string,string> = {members:'Manage people', audit:'Group activity', settings:'Group settings', balances:'All balances'};
  const filters = [
    {label:'Label', value:labelFilter, set:setLabelFilter, options:[['','All labels'], ...Array.from(new Set(group.labels), l => [l,l])]},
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
        <GroupTabs activeTab={activeTab} expenseCount={expenseCount} remainingBills={remainingBills}
          onSelect={tab => tab === 'expenses' ? showExpenses() : changeTab(tab)} />
        <div className="row group-actions">
          {activeTab === 'bills' && !billsUnavailable && currentRole === 'owner'
            ? <button className="btn-primary add" onClick={() => setShowManageRecurring(true)}><SlidersHorizontal size={17} />Manage bills</button>
            : (approvedMembers.length > 0 || activeTab !== 'people') && <button className="btn-primary add" onClick={openNewExpense}>
              <Plus size={18} />{approvedMembers.length ? 'Add expense' : 'Add person'}
            </button>}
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
            <p>Tap the member count above to add your first member, or open the group menu to invite others.</p>
          </div>}

          <GroupInsights expenses={expenses} symbol={currencySymbol} members={members}
            currentMemberId={currentMemberId} getMemberName={getMemberName} />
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
            {regularExpenses.length ? timeFilter === 'This Month' && !labelFilter && memberFilter === 'All' && !searchQuery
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
          </div> : <MonthlyFixedExpenses month={billMonth} onMonthChange={setSelectedMonth} getBillMonth={getBillMonth}
            hasBills={recurringExpenses.length > 0} getMemberName={getMemberName}
            expenses={expenses} currencySymbol={currencySymbol} currentRole={currentRole}
            renderPayments={expenseRows} onSettleMonth={(expense, cycleDateStr, paid) => {
              if (!approvedMembers.length) return openNewExpense();
              setRecurringToPay({template: expense, cycleDateStr, paid}); setShowAddExpense(true);
            }} />}
        </div>}
        {activeTab === 'members' && <MembersPanel group={group} members={accessRows} roster={members} initialEditor={editor} currentRole={currentRole} />}
        {activeTab === 'audit' && <div className="sub-panel"><AuditLogViewer groupId={group.id} currencySymbol={currencySymbol} /></div>}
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
              .some(rows => rows?.some(row => row.member_id === m.id)))}
          currency={group.currency}
          currencySymbol={currencySymbol}
          currentMemberId={currentMemberId}
          initialData={expenseToEdit}
          groupLabels={Array.from(new Set<string>([
            ...(group.labels ?? []),
            ...(expenseToEdit?.labels ?? []),
          ]))}
          linkedBillName={recurringExpenses.find(t => t.id === expenseToEdit?.recurring_expense_id)?.name}
          recurringTemplate={recurringToPay?.template}
          cycleDateStr={recurringToPay?.cycleDateStr}
          paidAlready={recurringToPay?.paid}
          paidCycles={recurringToPay ? expenses.filter(e => e.recurring_expense_id === recurringToPay.template.id)
            .flatMap(e => e.cycle_date ? [e.cycle_date] : []) : undefined}
          onSaved={setExpenseNotice}
          onClose={refresh => {
            setShowAddExpense(false);
            setExpenseToEdit(null);
            setRecurringToPay(null);
            if (refresh) router.refresh();
          }}
        />
      )}
      {showManageRecurring && (
        <ManageRecurringExpensesModal
          groupId={group.id}
          members={members}
          currencySymbol={currencySymbol}
          currentMemberId={currentMemberId}
          recurringExpenses={recurringExpenses}
          onClose={changed => {
            setShowManageRecurring(false);
            if (changed) router.refresh();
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
