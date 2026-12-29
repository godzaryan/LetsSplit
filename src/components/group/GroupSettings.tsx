'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { errorMessage, symbolFor } from '@/lib/display';
import type { Group } from '@/lib/ledger';
import { useProgressRouter } from '../ui/GlobalLoader';
import ConfirmDialog from '../ui/ConfirmDialog';
import { Busy } from '../ui/Brand';

export default function GroupSettings({ group, currentRole }: { group: Group; currentRole: string }) {
  const [copyState, setCopyState] = useState('');
  const currencySymbol = symbolFor(group.currency);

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

function GroupLabelsEditor({ group }: { group: Group }) {
  const [labelsText, setLabelsText] = useState(group.labels ? group.labels.join(', ') : '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const supabase = createClient();
  const router = useProgressRouter();

  const handleSaveLabels = async () => {
    setIsSaving(true);
    setSaveMessage('');

    const labelArray = Array.from(new Set(labelsText.split(',').map(label => label.trim()).filter(Boolean)));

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

function ExpenseEditingSettings({ group }: { group: Group }) {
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

function DeleteGroupSettings({ group }: { group: Group }) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const supabase = createClient();
  const router = useProgressRouter();

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError('');

    try {
      const { error } = await supabase.from('groups').delete().eq('id', group.id);
      if (error) throw error;

      // Navigate to dashboard on success
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setDeleteError(errorMessage(err, 'Failed to delete group'));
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

      {deleteError && (
        <div style={{ marginBottom: '16px', color: 'var(--accent-danger)', fontSize: '13px' }}>
          {deleteError}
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
