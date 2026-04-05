import { useState } from 'react';
import { supabase } from './supabaseClient';
import './Settings.css';

const MAX_RELATIVES = 4;

/* ─── Inline save/cancel controls ───────────────────────────── */
function EditControls({ onSave, onCancel, saving, disabled }) {
  return (
    <div className="edit-controls">
      <button className="edit-btn edit-btn--save" onClick={onSave} disabled={saving || disabled}>
        {saving ? 'Saving…' : 'Save'}
      </button>
      <button className="edit-btn edit-btn--cancel" onClick={onCancel} disabled={saving}>
        Cancel
      </button>
    </div>
  );
}

/* ─── Delete confirmation inline ─────────────────────────────── */
function DeleteConfirm({ name, onConfirm, onCancel, deleting }) {
  return (
    <div className="delete-confirm">
      <p>Remove <strong>{name}</strong> from your care circle? This cannot be undone.</p>
      <div className="delete-confirm__actions">
        <button className="edit-btn edit-btn--danger" onClick={onConfirm} disabled={deleting}>
          {deleting ? 'Removing…' : 'Yes, remove'}
        </button>
        <button className="edit-btn edit-btn--cancel" onClick={onCancel} disabled={deleting}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ─── Settings page ──────────────────────────────────────────── */
export default function Settings({
  session,
  profile,
  relatives,
  onUpdateProfile,
  onUpdateRelatives,
  onSignOut,
  onBack,
}) {
  // Profile name editing
  const [editingName, setEditingName]   = useState(false);
  const [nameValue, setNameValue]       = useState(profile.name);
  const [savingName, setSavingName]     = useState(false);

  // Relative inline editing
  const [editingRelId, setEditingRelId]       = useState(null);
  const [editingRelName, setEditingRelName]   = useState('');
  const [savingRelId, setSavingRelId]         = useState(null);

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId]           = useState(null);

  // Add new relative
  const [addingName, setAddingName]   = useState('');
  const [showAdd, setShowAdd]         = useState(false);
  const [savingAdd, setSavingAdd]     = useState(false);

  // General error
  const [error, setError] = useState('');

  /* ── Profile name ── */
  async function saveProfileName() {
    const trimmed = nameValue.trim();
    if (!trimmed || trimmed === profile.name) { setEditingName(false); return; }
    setSavingName(true);
    setError('');
    const { error: err } = await supabase
      .from('profiles')
      .update({ name: trimmed })
      .eq('id', session.user.id);
    if (err) { setError(err.message); }
    else { onUpdateProfile({ ...profile, name: trimmed }); setEditingName(false); }
    setSavingName(false);
  }

  /* ── Relative rename ── */
  function startEditRel(rel) {
    setEditingRelId(rel.id);
    setEditingRelName(rel.name);
    setConfirmDeleteId(null);
  }

  async function saveRelName() {
    const trimmed = editingRelName.trim();
    if (!trimmed) return;
    setSavingRelId(editingRelId);
    setError('');
    const { error: err } = await supabase
      .from('relatives')
      .update({ name: trimmed })
      .eq('id', editingRelId);
    if (err) { setError(err.message); }
    else {
      onUpdateRelatives(relatives.map(r => r.id === editingRelId ? { ...r, name: trimmed } : r));
      setEditingRelId(null);
    }
    setSavingRelId(null);
  }

  /* ── Relative delete ── */
  async function confirmDelete(id) {
    setDeletingId(id);
    setError('');
    const { error: err } = await supabase
      .from('relatives')
      .delete()
      .eq('id', id);
    if (err) { setError(err.message); }
    else { onUpdateRelatives(relatives.filter(r => r.id !== id)); }
    setDeletingId(null);
    setConfirmDeleteId(null);
  }

  /* ── Add relative ── */
  async function saveNewRelative() {
    const trimmed = addingName.trim();
    if (!trimmed) return;
    setSavingAdd(true);
    setError('');
    const { data, error: err } = await supabase
      .from('relatives')
      .insert({ user_id: session.user.id, name: trimmed, sort_order: relatives.length })
      .select()
      .single();
    if (err) { setError(err.message); }
    else {
      onUpdateRelatives([...relatives, data]);
      setAddingName('');
      setShowAdd(false);
    }
    setSavingAdd(false);
  }

  return (
    <div className="app">
      {/* Navbar */}
      <nav className="navbar">
        <div className="navbar__inner">
          <div className="navbar__brand">
            <svg className="navbar__logo" viewBox="0 0 32 32" fill="none">
              <circle cx="16" cy="16" r="16" fill="#3B82A0" />
              <path d="M16 8c-2.5 0-4.5 2-4.5 4.5 0 4 4.5 9.5 4.5 9.5s4.5-5.5 4.5-9.5C20.5 10 18.5 8 16 8z" fill="white" opacity="0.9"/>
              <circle cx="16" cy="12.5" r="1.5" fill="#3B82A0" />
            </svg>
            <span className="navbar__name">CareCircle</span>
          </div>
          <div className="navbar__actions">
            <button className="navbar__btn navbar__btn--ghost" onClick={onBack} aria-label="Back to dashboard">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
              </svg>
            </button>
            <button className="navbar__avatar" aria-label="Account" title={session.user.email}>
              <span>{profile.name.slice(0, 1).toUpperCase()}</span>
            </button>
          </div>
        </div>
      </nav>

      <main className="main">
        <div className="main__inner settings-inner">
          <h1 className="settings-page-title">Settings</h1>

          {error && (
            <div className="settings-error" role="alert">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              {error}
            </div>
          )}

          {/* ── Your profile ── */}
          <section className="settings-section">
            <h2 className="settings-section__title">Your profile</h2>
            <div className="settings-card">
              <div className="settings-row">
                <div className="settings-row__meta">
                  <p className="settings-row__label">Display name</p>
                  {!editingName && (
                    <p className="settings-row__value">{profile.name}</p>
                  )}
                </div>
                {!editingName ? (
                  <button className="ghost-btn" onClick={() => { setNameValue(profile.name); setEditingName(true); }}>
                    Edit
                  </button>
                ) : null}
              </div>

              {editingName && (
                <div className="settings-edit-block">
                  <input
                    className="settings-input"
                    type="text"
                    value={nameValue}
                    onChange={e => setNameValue(e.target.value)}
                    autoFocus
                    onKeyDown={e => { if (e.key === 'Enter') saveProfileName(); if (e.key === 'Escape') setEditingName(false); }}
                  />
                  <EditControls
                    onSave={saveProfileName}
                    onCancel={() => setEditingName(false)}
                    saving={savingName}
                    disabled={!nameValue.trim()}
                  />
                </div>
              )}

              <div className="settings-row settings-row--muted">
                <div className="settings-row__meta">
                  <p className="settings-row__label">Email</p>
                  <p className="settings-row__value">{session.user.email}</p>
                </div>
              </div>
            </div>
          </section>

          {/* ── People you care for ── */}
          <section className="settings-section">
            <h2 className="settings-section__title">People you care for</h2>
            <div className="settings-card">
              {relatives.map((rel, i) => (
                <div key={rel.id} className="settings-relative-block">
                  <div className="settings-row">
                    <div className="settings-row__meta">
                      <p className="settings-row__label">Relative {i + 1}</p>
                      {editingRelId !== rel.id && (
                        <p className="settings-row__value">{rel.name}</p>
                      )}
                    </div>
                    {editingRelId !== rel.id && confirmDeleteId !== rel.id && (
                      <div className="settings-row__actions">
                        <button className="ghost-btn" onClick={() => startEditRel(rel)}>Edit</button>
                        <button className="ghost-btn ghost-btn--danger" onClick={() => { setConfirmDeleteId(rel.id); setEditingRelId(null); }}>
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  {editingRelId === rel.id && (
                    <div className="settings-edit-block">
                      <input
                        className="settings-input"
                        type="text"
                        value={editingRelName}
                        onChange={e => setEditingRelName(e.target.value)}
                        autoFocus
                        onKeyDown={e => { if (e.key === 'Enter') saveRelName(); if (e.key === 'Escape') setEditingRelId(null); }}
                      />
                      <EditControls
                        onSave={saveRelName}
                        onCancel={() => setEditingRelId(null)}
                        saving={savingRelId === rel.id}
                        disabled={!editingRelName.trim()}
                      />
                    </div>
                  )}

                  {confirmDeleteId === rel.id && (
                    <DeleteConfirm
                      name={rel.name}
                      onConfirm={() => confirmDelete(rel.id)}
                      onCancel={() => setConfirmDeleteId(null)}
                      deleting={deletingId === rel.id}
                    />
                  )}
                </div>
              ))}

              {/* Add relative */}
              {relatives.length < MAX_RELATIVES && (
                <div className="settings-add-block">
                  {!showAdd ? (
                    <button className="settings-add-btn" onClick={() => setShowAdd(true)}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                      Add a relative
                    </button>
                  ) : (
                    <div className="settings-edit-block">
                      <input
                        className="settings-input"
                        type="text"
                        placeholder="Relative's name"
                        value={addingName}
                        onChange={e => setAddingName(e.target.value)}
                        autoFocus
                        onKeyDown={e => { if (e.key === 'Enter') saveNewRelative(); if (e.key === 'Escape') { setShowAdd(false); setAddingName(''); } }}
                      />
                      <EditControls
                        onSave={saveNewRelative}
                        onCancel={() => { setShowAdd(false); setAddingName(''); }}
                        saving={savingAdd}
                        disabled={!addingName.trim()}
                      />
                    </div>
                  )}
                </div>
              )}

              {relatives.length >= MAX_RELATIVES && (
                <p className="settings-limit-note">You've reached the maximum of {MAX_RELATIVES} relatives.</p>
              )}
            </div>
          </section>

          {/* ── Account ── */}
          <section className="settings-section">
            <h2 className="settings-section__title">Account</h2>
            <div className="settings-card">
              <div className="settings-row">
                <div className="settings-row__meta">
                  <p className="settings-row__label">Sign out</p>
                  <p className="settings-row__value settings-row__value--muted">You'll be returned to the login screen.</p>
                </div>
                <button className="ghost-btn ghost-btn--danger" onClick={onSignOut}>
                  Sign out
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
