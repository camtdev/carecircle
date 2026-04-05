import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import './MedicationsPage.css';

/* ─── Constants ──────────────────────────────────────────────── */
export const FREQUENCY_OPTIONS = [
  { value: 'once_daily',        label: 'Once daily' },
  { value: 'twice_daily',       label: 'Twice daily' },
  { value: 'three_times_daily', label: 'Three times daily' },
  { value: 'weekly',            label: 'Weekly' },
  { value: 'as_needed',         label: 'As needed' },
];

const PRESCRIPTION_TYPES = [
  { value: 'nhs',     label: 'NHS' },
  { value: 'private', label: 'Private' },
];

function getFreqLabel(value) {
  return FREQUENCY_OPTIONS.find(f => f.value === value)?.label ?? value;
}

/* ─── Refill status ──────────────────────────────────────────── */
export function getRefillStatus(date) {
  if (!date) return { label: 'No refill date', variant: 'neutral' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const refill = new Date(date + 'T00:00:00');
  const days   = Math.floor((refill - today) / 86400000);
  const label  = refill.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric',
    ...(refill.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
  });
  if (days < 0)   return { label: 'Overdue',  variant: 'red' };
  if (days <= 7)  return { label,             variant: 'red' };
  if (days <= 14) return { label,             variant: 'amber' };
  return              { label,               variant: 'green' };
}

/* ─── Helpers ────────────────────────────────────────────────── */
function emptyForm() {
  return {
    name:              '',
    dosage:            '',
    frequency:         'once_daily',
    prescribing_gp:    '',
    pharmacy:          '',
    prescription_type: '',
    next_refill_date:  '',
    notes:             '',
  };
}

/* ─── MedicationsPage ────────────────────────────────────────── */
export default function MedicationsPage({ session, relative, onBack }) {
  const [meds,    setMeds]    = useState([]);
  const [loading, setLoading] = useState(true);

  const [showForm,  setShowForm]  = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form,      setForm]      = useState(emptyForm());
  const [saving,    setSaving]    = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting,        setDeleting]        = useState(false);

  /* ── Load ── */
  const loadMeds = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('medications')
      .select('*')
      .eq('relative_id', relative.id)
      .order('next_refill_date', { nullsFirst: false })
      .order('name');
    setMeds(data || []);
    setLoading(false);
  }, [relative.id]);

  useEffect(() => { loadMeds(); }, [loadMeds]);

  /* ── Form ── */
  function openAdd() {
    setForm(emptyForm());
    setEditingId(null);
    setFormError('');
    setShowForm(true);
    setConfirmDeleteId(null);
  }

  function openEdit(med) {
    setForm({
      name:              med.name,
      dosage:            med.dosage            ?? '',
      frequency:         med.frequency,
      prescribing_gp:    med.prescribing_gp    ?? '',
      pharmacy:          med.pharmacy          ?? '',
      prescription_type: med.prescription_type ?? '',
      next_refill_date:  med.next_refill_date  ?? '',
      notes:             med.notes             ?? '',
    });
    setEditingId(med.id);
    setFormError('');
    setShowForm(true);
    setConfirmDeleteId(null);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormError('');
  }

  function setField(key, val) { setForm(f => ({ ...f, [key]: val })); }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) { setFormError('Please enter a medication name.'); return; }
    setSaving(true);
    setFormError('');

    const fields = {
      name:              form.name.trim(),
      dosage:            form.dosage.trim()         || null,
      frequency:         form.frequency,
      prescribing_gp:    form.prescribing_gp.trim() || null,
      pharmacy:          form.pharmacy.trim()        || null,
      prescription_type: form.prescription_type      || null,
      next_refill_date:  form.next_refill_date       || null,
      notes:             form.notes.trim()           || null,
    };

    const { error } = editingId
      ? await supabase.from('medications').update(fields).eq('id', editingId)
      : await supabase.from('medications').insert({
          ...fields,
          user_id:     session.user.id,
          relative_id: relative.id,
        });

    if (error) { setFormError(error.message); }
    else       { closeForm(); await loadMeds(); }
    setSaving(false);
  }

  async function handleDelete(id) {
    setDeleting(true);
    await supabase.from('medications').delete().eq('id', id);
    setConfirmDeleteId(null);
    setDeleting(false);
    await loadMeds();
  }

  /* ── Render ── */
  return (
    <div className="app">
      {/* Navbar */}
      <nav className="navbar">
        <div className="navbar__inner">
          <div className="navbar__brand">
            <button className="navbar__btn navbar__btn--ghost" onClick={onBack} aria-label="Back to dashboard">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
              </svg>
            </button>
            <span className="navbar__name">Medications</span>
          </div>
          <div className="cal-navbar-rel">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
            </svg>
            <span>{relative.name}</span>
          </div>
        </div>
      </nav>

      <main className="main">
        <div className="main__inner meds-page">

          {/* ── List card ── */}
          <div className="meds-list-card">
            <div className="meds-list-header">
              <div>
                <h2 className="meds-list-title">Current Medications</h2>
                <p className="meds-list-meta">
                  {loading ? 'Loading…' : meds.length === 0
                    ? 'No medications added yet'
                    : `${meds.length} medication${meds.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <button className="cal-add-btn" onClick={openAdd}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Add medication
              </button>
            </div>

            {!loading && meds.length === 0 && (
              <div className="meds-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z"/>
                  <line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
                </svg>
                <p>No medications added yet.</p>
                <p>Click <strong>Add medication</strong> to get started.</p>
              </div>
            )}

            {meds.length > 0 && (
              <ul className="meds-list">
                {meds.map(med => {
                  const status = getRefillStatus(med.next_refill_date);
                  return (
                    <li key={med.id} className="med-item">
                      <div className="med-item__main">

                        {/* Top row: name + dosage / refill status */}
                        <div className="med-item__top-row">
                          <div className="med-item__identity">
                            <span className="med-item__name">{med.name}</span>
                            {med.dosage && (
                              <span className="med-dosage-badge">{med.dosage}</span>
                            )}
                          </div>
                          <span className={`med-refill-status med-refill-status--${status.variant}`}>
                            {(status.variant === 'red' || status.variant === 'amber') && status.label !== 'Overdue' && (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                              </svg>
                            )}
                            {status.label}
                          </span>
                        </div>

                        {/* Detail row: frequency + prescription type */}
                        <div className="med-item__detail-row">
                          <span className="med-freq-badge">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                            </svg>
                            {getFreqLabel(med.frequency)}
                          </span>
                          {med.prescription_type && (
                            <span className={`med-rx-badge med-rx-badge--${med.prescription_type}`}>
                              {PRESCRIPTION_TYPES.find(p => p.value === med.prescription_type)?.label}
                            </span>
                          )}
                        </div>

                        {/* Provider row: GP + pharmacy */}
                        {(med.prescribing_gp || med.pharmacy) && (
                          <div className="med-item__provider-row">
                            {med.prescribing_gp && (
                              <span className="med-item__provider-detail">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                                </svg>
                                {med.prescribing_gp}
                              </span>
                            )}
                            {med.pharmacy && (
                              <span className="med-item__provider-detail">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
                                </svg>
                                {med.pharmacy}
                              </span>
                            )}
                          </div>
                        )}

                        {med.notes && (
                          <p className="med-item__notes">{med.notes}</p>
                        )}
                      </div>

                      {confirmDeleteId !== med.id ? (
                        <div className="med-item__actions">
                          <button className="ghost-btn" onClick={() => openEdit(med)}>Edit</button>
                          <button className="ghost-btn ghost-btn--danger" onClick={() => setConfirmDeleteId(med.id)}>Delete</button>
                        </div>
                      ) : (
                        <div className="cal-delete-confirm">
                          <p>Delete <strong>{med.name}</strong>? This cannot be undone.</p>
                          <div className="cal-delete-confirm__actions">
                            <button className="edit-btn edit-btn--danger" onClick={() => handleDelete(med.id)} disabled={deleting}>
                              {deleting ? 'Deleting…' : 'Yes, delete'}
                            </button>
                            <button className="edit-btn edit-btn--cancel" onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </main>

      {/* ── Add / Edit modal ── */}
      {showForm && (
        <div
          className="cal-overlay"
          onClick={e => { if (e.target === e.currentTarget) closeForm(); }}
          role="dialog" aria-modal="true"
          aria-label={editingId ? 'Edit medication' : 'Add medication'}
        >
          <div className="cal-modal">
            <div className="cal-modal__header">
              <h2 className="cal-modal__title">
                {editingId ? 'Edit medication' : 'Add medication'}
              </h2>
              <button className="cal-modal__close" onClick={closeForm} aria-label="Close">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {formError && <div className="cal-form-error" role="alert">{formError}</div>}

            <form className="cal-form" onSubmit={handleSave} noValidate>

              <div className="cal-form__row">
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-name">
                    Medication name <span className="cal-form__req">*</span>
                  </label>
                  <input
                    id="f-name" className="cal-form__input" type="text"
                    placeholder="e.g. Metformin"
                    value={form.name}
                    onChange={e => setField('name', e.target.value)}
                    autoFocus required
                  />
                </div>
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-dosage">Dosage (optional)</label>
                  <input
                    id="f-dosage" className="cal-form__input" type="text"
                    placeholder="e.g. 500mg"
                    value={form.dosage}
                    onChange={e => setField('dosage', e.target.value)}
                  />
                </div>
              </div>

              <div className="cal-form__row">
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-freq">Frequency</label>
                  <select
                    id="f-freq" className="cal-form__input"
                    value={form.frequency}
                    onChange={e => setField('frequency', e.target.value)}
                  >
                    {FREQUENCY_OPTIONS.map(f => (
                      <option key={f.value} value={f.value}>{f.label}</option>
                    ))}
                  </select>
                </div>
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-rx-type">Prescription type (optional)</label>
                  <select
                    id="f-rx-type" className="cal-form__input"
                    value={form.prescription_type}
                    onChange={e => setField('prescription_type', e.target.value)}
                  >
                    <option value="">Not specified</option>
                    {PRESCRIPTION_TYPES.map(p => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cal-form__row">
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-gp">Prescribing GP (optional)</label>
                  <input
                    id="f-gp" className="cal-form__input" type="text"
                    placeholder="e.g. Dr. Smith"
                    value={form.prescribing_gp}
                    onChange={e => setField('prescribing_gp', e.target.value)}
                  />
                </div>
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-pharmacy">Pharmacy (optional)</label>
                  <input
                    id="f-pharmacy" className="cal-form__input" type="text"
                    placeholder="e.g. Boots"
                    value={form.pharmacy}
                    onChange={e => setField('pharmacy', e.target.value)}
                  />
                </div>
              </div>

              <div className="cal-form__field">
                <label className="cal-form__label" htmlFor="f-refill">Next refill date (optional)</label>
                <input
                  id="f-refill" className="cal-form__input" type="date"
                  value={form.next_refill_date}
                  onChange={e => setField('next_refill_date', e.target.value)}
                />
              </div>

              <div className="cal-form__field">
                <label className="cal-form__label" htmlFor="f-notes">Notes (optional)</label>
                <textarea
                  id="f-notes" className="cal-form__input cal-form__textarea"
                  rows={3} placeholder="e.g. Take with food, avoid grapefruit…"
                  value={form.notes}
                  onChange={e => setField('notes', e.target.value)}
                />
              </div>

              <div className="cal-form__actions">
                <button type="button" className="cal-form__cancel" onClick={closeForm}>Cancel</button>
                <button type="submit" className="cal-form__submit" disabled={saving || !form.name.trim()}>
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add medication'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
