'use client';

import { Busy } from '../ui/Brand';
import { createClient } from '@/lib/supabase/client';
import { useEffect, useState, useRef, useCallback } from 'react';
import { ReceiptIcon } from '../ui/Icons';
import { FileText, Users, Settings, CalendarClock, Flame } from 'lucide-react';

interface AuditLogViewerProps {
  groupId: string;
  currencySymbol: string;
}

type AuditData = {
  description?: string; total_amount?: number; name?: string; amount?: number;
  labels?: string[]; allow_any_member_to_edit_expenses?: boolean;
  monthly_salary?: number; is_active?: boolean;
  date?: string; morning?: boolean; afternoon?: boolean; night?: boolean;
};

interface AuditEntry {
  id: string;
  expense_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  changed_by: string;
  old_data: AuditData | null;
  new_data: AuditData | null;
  created_at: string;
  users: { display_name: string | null; email: string | null } | null;
}

export default function AuditLogViewer({
  groupId,
  currencySymbol,
}: AuditLogViewerProps) {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  
  const PAGE_SIZE = 50;
  const observer = useRef<IntersectionObserver | null>(null);
  const supabase = createClient();

  const fetching = useRef(false);
  const fetchLogs = useCallback(async (offset = 0) => {
    if (fetching.current) return;
    fetching.current = true;
    setFailed(false);
    try {
      if (offset === 0) setLoading(true);
      else setLoadingMore(true);

      const { data, error } = await supabase
        .from('audit_logs')
        .select(`
          id,
          expense_id,
          entity_type,
          entity_id,
          action,
          changed_by,
          old_data,
          new_data,
          created_at,
          users:changed_by (
            display_name,
            email
          )
        `)
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1)
        .overrideTypes<AuditEntry[], { merge: false }>();

      if (error) throw error;

      if (data) {
        setLogs(prev => offset === 0 ? data : [...prev, ...data]);
        setHasMore(data.length === PAGE_SIZE);
      }
    } catch {
      setFailed(true);
    } finally {
      fetching.current = false;
      setLoading(false);
      setLoadingMore(false);
    }
  }, [groupId, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchLogs(), 0);
    return () => {
      window.clearTimeout(timer);
      observer.current?.disconnect();
    };
  }, [fetchLogs]);

  const lastElementRef = useCallback((node: HTMLDivElement) => {
    observer.current?.disconnect();
    if (!node || failed || loading || loadingMore || !hasMore) return;
    
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        fetchLogs(logs.length);
      }
    });
    
    if (node) observer.current.observe(node);
  }, [failed, loading, loadingMore, hasMore, logs.length, fetchLogs]);

  const getChangedByName = (log: AuditEntry) => {
    const u = log.users;
    return u?.display_name || u?.email?.split('@')[0] || 'System';
  };

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    const now = new Date();
    const diff = now.getTime() - d.getTime();

    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const getEntityIcon = (type: string) => {
    switch (type) {
      case 'group_settings': return <Settings size={14} />;
      case 'maid': return <Users size={14} />;
      case 'scheduled_expense': return <CalendarClock size={14} />;
      case 'cylinder_usage': return <Flame size={14} />;
      case 'expense':
      default: return <FileText size={14} />;
    }
  };

  const getActionColor = (action: string) => {
    if (action === 'created') return 'var(--accent-success)';
    if (action === 'deleted') return 'var(--accent-danger)';
    return 'var(--accent-warning)';
  };

  const renderLogDetails = (log: AuditEntry) => {
    const type = log.entity_type || 'expense';
    const action = log.action;
    const oldD = log.old_data || {};
    const newD = log.new_data || {};

    if (type === 'expense') {
      const description = newD.description || oldD.description || 'Unknown expense';
      return (
        <>
          <p style={{ fontSize: '13px', fontWeight: 500, wordBreak: 'break-word' }}>
            <span style={{ fontWeight: 700 }}>{getChangedByName(log)}</span> {action} expense <span style={{ color: 'var(--text-secondary)' }}>“{description}”</span>
          </p>
          {action === 'updated' && (
            <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {oldD.total_amount !== newD.total_amount && (
                <p>Amount: {currencySymbol}{Number(oldD.total_amount).toFixed(2)} → {currencySymbol}{Number(newD.total_amount).toFixed(2)}</p>
              )}
              {oldD.description !== newD.description && (
                <p>Description changed from “{oldD.description}” to “{newD.description}”</p>
              )}
            </div>
          )}
        </>
      );
    }

    if (type === 'group_settings') {
      return (
        <>
          <p style={{ fontSize: '13px', fontWeight: 500 }}>
            <span style={{ fontWeight: 700 }}>{getChangedByName(log)}</span> updated Group Settings
          </p>
          <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
            {oldD.allow_any_member_to_edit_expenses !== newD.allow_any_member_to_edit_expenses && (
              <p>Expense Edit Permission: {newD.allow_any_member_to_edit_expenses ? 'Anyone can edit' : 'Restricted to Creator/Payer/Admin'}</p>
            )}
            {oldD.labels !== newD.labels && (
              <p>Labels updated</p>
            )}
          </div>
        </>
      );
    }

    if (type === 'maid') {
      const name = newD.name || oldD.name || 'Maid';
      return (
        <>
          <p style={{ fontSize: '13px', fontWeight: 500 }}>
            <span style={{ fontWeight: 700 }}>{getChangedByName(log)}</span> {action} Maid details for <span style={{ color: 'var(--text-secondary)' }}>“{name}”</span>
          </p>
          {action === 'updated' && (
            <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {oldD.monthly_salary !== newD.monthly_salary && (
                <p>Salary: {currencySymbol}{oldD.monthly_salary} → {currencySymbol}{newD.monthly_salary}</p>
              )}
              {oldD.is_active !== newD.is_active && (
                <p>Status: {newD.is_active ? 'Active' : 'Inactive (Left)'}</p>
              )}
            </div>
          )}
        </>
      );
    }

    if (type === 'scheduled_expense') {
      const name = newD.name || oldD.name || 'Scheduled Expense';
      return (
        <>
          <p style={{ fontSize: '13px', fontWeight: 500 }}>
            <span style={{ fontWeight: 700 }}>{getChangedByName(log)}</span> {action} Scheduled Expense <span style={{ color: 'var(--text-secondary)' }}>“{name}”</span>
          </p>
          {action === 'updated' && (
            <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {oldD.amount !== newD.amount && (
                <p>Amount: {currencySymbol}{oldD.amount} → {currencySymbol}{newD.amount}</p>
              )}
            </div>
          )}
        </>
      );
    }

    if (type === 'cylinder_usage') {
      const date = newD.date || oldD.date;
      return (
        <>
          <p style={{ fontSize: '13px', fontWeight: 500 }}>
            <span style={{ fontWeight: 700 }}>{getChangedByName(log)}</span> logged Cylinder usage for <span style={{ color: 'var(--text-secondary)' }}>{date}</span>
          </p>
          <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
            <p>
              Morning: {newD.morning ? 'Yes' : 'No'} | 
              Afternoon: {newD.afternoon ? 'Yes' : 'No'} | 
              Night: {newD.night ? 'Yes' : 'No'}
            </p>
          </div>
        </>
      );
    }

    // Fallback
    return (
      <p style={{ fontSize: '13px', fontWeight: 500 }}>
        <span style={{ fontWeight: 700 }}>{getChangedByName(log)}</span> {action} {type}
      </p>
    );
  };

  if (loading && logs.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
        <Busy>Loading group activity…</Busy>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: '700px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h3 style={{ fontWeight: 700, fontSize: '16px', marginBottom: '2px' }}>Universal Audit Timeline</h3>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Immutable record of all actions across your group
          </p>
        </div>
      </div>

      {failed && !logs.length ? null : logs.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
          <div style={{ fontSize: '36px', marginBottom: '8px' }}><ReceiptIcon size={32} /></div>
          <p style={{ fontWeight: 600, marginBottom: '4px' }}>No activity yet</p>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Changes to the group will appear here.
          </p>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          {/* Timeline line */}
          <div style={{
            position: 'absolute', left: '15px', top: '0', bottom: '0', width: '2px', background: 'var(--border-subtle)',
          }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {logs.map((log, index) => {
              const isLastElement = index === logs.length - 1;
              return (
                <div key={log.id} ref={isLastElement ? lastElementRef : null} style={{ display: 'flex', gap: '16px', paddingLeft: '4px' }}>
                  
                  {/* Timeline dot */}
                  <div style={{
                    width: '24px', height: '24px', borderRadius: '50%', background: 'var(--bg-primary)',
                    border: `2px solid ${getActionColor(log.action)}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, zIndex: 1, color: getActionColor(log.action)
                  }}>
                    {getEntityIcon(log.entity_type || 'expense')}
                  </div>

                  {/* Content */}
                  <div className="card" style={{ flex: 1, padding: '14px 16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ flex: '1 1 min-content', minWidth: '150px' }}>
                        {renderLogDetails(log)}
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0, marginLeft: '12px' }}>
                        {formatTime(log.created_at)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {loadingMore && (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '13px' }}>
              <Busy>Loading older activity…</Busy>
            </div>
          )}
          {!hasMore && logs.length > 0 && (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--border-active)', fontSize: '13px', fontWeight: 600 }}>
              End of history
            </div>
          )}
        </div>
      )}
      {failed && <div className="card stack">
        <p role="alert">Could not load {logs.length ? 'older ' : ''}activity.</p>
        <button className="btn-secondary" onClick={() => fetchLogs(logs.length)}>Try again</button>
      </div>}
    </div>
  );
}
