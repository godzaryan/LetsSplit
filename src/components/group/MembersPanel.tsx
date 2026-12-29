'use client';

import { Busy } from '../ui/Brand';
import { createClient } from '@/lib/supabase/client';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import { useState } from 'react';
import { Face } from '../ui/Faces';
import ConfirmDialog from '../ui/ConfirmDialog';

interface MembersPanelProps {
  group: any;
  members: any[];
  currentRole: string;
  initialEditor: string;
  roster: Array<{
    id: string; roster_state: string; roster_name: string; payment_upi: string; faceIndex: number; faceKey: string;
  }>;
}

export default function MembersPanel({
  group,
  members,
  currentRole,
  initialEditor,
  roster,
}: MembersPanelProps) {
  const initial = roster.find(m => m.id === initialEditor);
  const [editing, setEditing] = useState<string | null>(initialEditor || null);
  const [name, setName] = useState(initial?.roster_name ?? '');
  const [upi, setUpi] = useState(initial?.payment_upi ?? '');
  const [action, setAction] = useState('');
  const loading = !!action;
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const router = useProgressRouter();
  const supabase = createClient();
  const canManage = currentRole === 'owner' || currentRole === 'admin';

  function openEditor(member?: { id: string; roster_name: string; payment_upi: string }) {
    setEditing(member?.id ?? 'new');
    setName(member?.roster_name ?? '');
    setUpi(member?.payment_upi ?? '');
    window.scrollTo(0,0);
  }

  async function save(memberId: string | null, archive: boolean) {
    if (loading) return;
    setAction(archive ? 'archive' : 'save');
    try {
      const { error } = await supabase.rpc('save_roster_member', {
        p_group: group.id, p_member: memberId, p_name: name, p_upi: upi, p_archive: archive,
      });
      if (error) throw error;
      setEditing(null);
      router.refresh();
    } catch (err) {
      setErrorAlert(err && typeof err === 'object' && 'message' in err ? String(err.message) : 'Could not save member');
    } finally {
      setMemberToRemove(null);
      setAction('');
    }
  }

  const handleApproveMember = async (memberId: string) => {
    if (loading) return;
    setAction('Approve' + memberId);
    try {
      const { error } = await supabase
        .from('group_members')
        .update({ status: 'approved' })
        .eq('id', memberId);

      if (error) throw error;
      router.refresh();
    } catch (err: any) {
      console.error('Failed to approve member:', err);
      setErrorAlert(err.message || 'Failed to approve member');
    } finally {
      setAction('');
    }
  };

  const handleRejectMember = async (memberId: string) => {
    if (loading) return;
    setAction('Reject' + memberId);
    try {
      const { error } = await supabase
        .from('group_members')
        .delete()
        .eq('id', memberId);

      if (error) throw error;
      router.refresh();
    } catch (err: any) {
      console.error('Failed to reject member:', err);
      setErrorAlert(err.message || 'Failed to reject member');
    } finally {
      setAction('');
    }
  };

  const approvedMembers = roster.filter(m => m.roster_state !== 'archived');
  const pendingMembers = members.filter(m => m.status === 'pending');

  return (
    <div className="animate-fade-in sub-panel">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '12px', flexWrap: 'wrap' }}>
        <h3 style={{ fontWeight: 800, fontSize: '15px', color: 'var(--text-primary)' }}>
          Members ({approvedMembers.length})
        </h3>
        <button className="btn-secondary" disabled={loading} onClick={() => openEditor()}>+ Add member</button>
      </div>
      {editing && (
        <form className="card stack" style={{marginBottom:16}} onSubmit={e => {
          e.preventDefault();
          void save(editing === 'new' ? null : editing, false);
        }}>
          <h3>{editing === 'new' ? 'New member' : 'Edit member'}</h3>
          <p>Choose a portrait by opening their card in People.</p>
          <label>Member name<input className="input-field" disabled={loading} value={name} onChange={e => setName(e.target.value)} maxLength={100} required autoFocus /></label>
          <label>Group UPI ID (optional)<input className="input-field" disabled={loading} value={upi} onChange={e => setUpi(e.target.value)} maxLength={254} /></label>
          <button className="btn-primary" disabled={loading || !name.trim()}>{action === 'save' ? <Busy>Saving member…</Busy> : 'Save member'}</button>
          <button type="button" className="btn-secondary" disabled={loading} onClick={() => setEditing(null)}>Cancel</button>
        </form>
      )}

      {/* Pending Requests Section (Only visible to managers) */}
      {canManage && pendingMembers.length > 0 && (
        <div style={{ marginBottom: '32px' }}>
          <h4 style={{ fontWeight: 700, fontSize: '13px', color: 'var(--accent-warning)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            Pending Requests ({pendingMembers.length})
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {pendingMembers.map((member) => {
              const name = member.users?.display_name || member.users?.email?.split('@')[0] || 'Unknown';
              const email = member.users?.email;
              return (
                <div key={member.id} style={{
                  padding: '14px 18px',
                  background: 'rgba(255, 170, 0, 0.05)',
                  borderRadius: '12px',
                  border: '1px solid rgba(255, 170, 0, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '14px',
                  flexWrap: 'wrap',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '50%',
                      background: 'rgba(255, 170, 0, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 800, fontSize: '16px', color: 'var(--accent-warning)', overflow: 'hidden'
                    }}>
                      {member.users?.avatar_url ? (
                        <img src={member.users.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>{name}</div>
                      {email && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{email}</div>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button disabled={loading} onClick={() => handleApproveMember(member.id)} className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px', minHeight: 'auto' }}>
                      {action === 'Approve' + member.id ? <Busy>Approving…</Busy> : 'Approve'}
                    </button>
                    <button disabled={loading} onClick={() => handleRejectMember(member.id)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', minHeight: 'auto', background: 'rgba(255, 26, 26, 0.1)', color: 'var(--accent-danger)' }}>
                      {action === 'Reject' + member.id ? <Busy>Rejecting…</Busy> : 'Reject'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Members list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {approvedMembers.map(member => (
          <div className="card member-line" key={member.id}>
            <Face index={member.faceIndex} storageKey={member.faceKey} />
            <div>
              <strong>{member.roster_name}</strong>
              {member.payment_upi && <small>{member.payment_upi}</small>}
            </div>
            <button className="btn-secondary" disabled={loading} onClick={() => openEditor(member)}>Edit</button>
            <button className="btn-secondary danger" disabled={loading} onClick={() => setMemberToRemove(member.id)}>Remove</button>
          </div>
        ))}
      </div>

      {/* Dialogs */}
      <ConfirmDialog
        isOpen={!!memberToRemove}
        title="Remove Member"
        message="Remove this person from new expenses? Their balances and past entries will stay available."
        confirmText="Remove"
        pending={action === 'archive' ? 'Removing…' : undefined}
        type="danger"
        onConfirm={() => save(memberToRemove, true)}
        onCancel={() => setMemberToRemove(null)}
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
