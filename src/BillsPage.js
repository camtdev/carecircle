import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import './BillsPage.css';

/* ─── Type definitions ───────────────────────────────────────── */
export const UTILITY_TYPES = [
  { value: 'gas',         label: 'Gas' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'water',       label: 'Water' },
  { value: 'broadband',   label: 'Broadband' },
  { value: 'tv',          label: 'TV / Streaming' },
  { value: 'phone',       label: 'Phone' },
];

export const INSURANCE_TYPES = [
  { value: 'home',     label: 'Home' },
  { value: 'contents', label: 'Contents' },
  { value: 'car',      label: 'Car' },
  { value: 'life',     label: 'Life' },
  { value: 'health',   label: 'Health' },
  { value: 'travel',   label: 'Travel' },
  { value: 'other',    label: 'Other' },
];

const FREQUENCY_OPTIONS = [
  { value: 'weekly',      label: 'Weekly' },
  { value: 'fortnightly', label: 'Fortnightly' },
  { value: 'monthly',     label: 'Monthly' },
  { value: 'one-off',     label: 'One-off' },
];

const ALL_TYPES = [...UTILITY_TYPES, ...INSURANCE_TYPES];

function typesForCat(cat) {
  return cat === 'utility' ? UTILITY_TYPES : INSURANCE_TYPES;
}

function getTypeLabel(type) {
  return ALL_TYPES.find(t => t.value === type)?.label ?? type;
}

function getFreqLabel(period) {
  return FREQUENCY_OPTIONS.find(f => f.value === period)?.label ?? period;
}

/* ─── Renewal status ─────────────────────────────────────────── */
export function getRenewalStatus(renewalDate) {
  if (!renewalDate) return { label: 'No date', variant: 'neutral' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const renewal = new Date(renewalDate + 'T00:00:00');
  const days    = Math.floor((renewal - today) / 86400000);
  const label   = renewal.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric',
    ...(renewal.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
  });
  if (days < 0)   return { label: 'Overdue', variant: 'red' };
  if (days <= 42) return { label,            variant: 'red' };
  if (days <= 91) return { label,            variant: 'amber' };
  return              { label,              variant: 'green' };
}

/* ─── Cost formatting ────────────────────────────────────────── */
function formatCost(cost, period) {
  if (cost === null || cost === undefined || cost === '') return null;
  const n = parseFloat(cost);
  if (isNaN(n)) return null;
  const str = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (period === 'annual')      return `${str} / yr`;
  if (period === 'weekly')      return `${str} / wk`;
  if (period === 'fortnightly') return `${str} / 2 wks`;
  if (period === 'one-off')     return `${str} (one-off)`;
  return `${str} / mo`;
}

/* ─── Helpers ────────────────────────────────────────────────── */
function emptyForm(category) {
  if (category === 'miscellaneous') {
    return {
      category,
      type:           '',
      provider_name:  '',
      cost:           '',
      cost_period:    'monthly',
      payment_day:    '',
      notes:          '',
      renewal_date:   '',
      account_number: '',
    };
  }
  return {
    category,
    type:           typesForCat(category)[0].value,
    provider_name:  '',
    cost:           '',
    cost_period:    'monthly',
    renewal_date:   '',
    account_number: '',
    payment_day:    '',
    notes:          '',
  };
}

function nounForTab(tab) {
  if (tab === 'insurance')    return { noun: 'policy',  nounPl: 'policies' };
  if (tab === 'miscellaneous') return { noun: 'service', nounPl: 'services' };
  return { noun: 'bill', nounPl: 'bills' };
}

/* ─── BillsPage ──────────────────────────────────────────────── */
export default function BillsPage({ session, relative, onBack }) {
  const [tab,     setTab]     = useState('utility');
  const [bills,   setBills]   = useState([]);
  const [loading, setLoading] = useState(true);

  const [showForm,   setShowForm]   = useState(false);
  const [editingId,  setEditingId]  = useState(null);
  const [form,       setForm]       = useState(emptyForm('utility'));
  const [saving,     setSaving]     = useState(false);
  const [formError,  setFormError]  = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting,        setDeleting]        = useState(false);

  /* ── Load ── */
  const loadBills = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('bills')
      .select('*')
      .eq('relative_id', relative.id)
      .order('renewal_date', { nullsFirst: false })
      .order('provider_name');
    setBills(data || []);
    setLoading(false);
  }, [relative.id]);

  useEffect(() => { loadBills(); }, [loadBills]);

  const tabBills = bills.filter(b => b.category === tab);

  /* ── Form ── */
  function openAdd() {
    setForm(emptyForm(tab));
    setEditingId(null);
    setFormError('');
    setShowForm(true);
    setConfirmDeleteId(null);
  }

  function openEdit(bill) {
    setForm({
      category:       bill.category,
      type:           bill.type,
      provider_name:  bill.provider_name,
      cost:           bill.cost !== null && bill.cost !== undefined ? String(bill.cost) : '',
      cost_period:    bill.cost_period,
      renewal_date:   bill.renewal_date   ?? '',
      account_number: bill.account_number ?? '',
      payment_day:    bill.payment_day    ?? '',
      notes:          bill.notes          ?? '',
    });
    setEditingId(bill.id);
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
    if (!form.provider_name.trim()) { setFormError('Please enter a name.'); return; }
    setSaving(true);
    setFormError('');

    const fields = {
      category:       form.category,
      type:           form.type || form.category,
      provider_name:  form.provider_name.trim(),
      cost:           form.cost !== '' ? parseFloat(form.cost) : null,
      cost_period:    form.cost_period,
      renewal_date:   form.renewal_date   || null,
      account_number: form.account_number.trim() || null,
      payment_day:    form.payment_day.trim()    || null,
      notes:          form.notes.trim()          || null,
    };

    const { error } = editingId
      ? await supabase.from('bills').update(fields).eq('id', editingId)
      : await supabase.from('bills').insert({
          ...fields,
          user_id:     session.user.id,
          relative_id: relative.id,
        });

    if (error) { setFormError(error.message); }
    else       { closeForm(); await loadBills(); }
    setSaving(false);
  }

  async function handleDelete(id) {
    setDeleting(true);
    await supabase.from('bills').delete().eq('id', id);
    setConfirmDeleteId(null);
    setDeleting(false);
    await loadBills();
  }

  /* ── Render ── */
  const { noun, nounPl } = nounForTab(tab);

  function modalTitle() {
    const base = tab === 'utility' ? 'bill' : tab === 'insurance' ? 'policy' : 'service';
    return editingId ? `Edit ${base}` : `Add ${base}`;
  }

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
            <span className="navbar__name">Bills &amp; Renewals</span>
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
        <div className="main__inner bills-page">

          {/* ── Category tabs ── */}
          <div className="bills-tabs" role="tablist" aria-label="Bills category">
            <button
              role="tab" aria-selected={tab === 'utility'}
              className={`bills-tab${tab === 'utility' ? ' bills-tab--active' : ''}`}
              onClick={() => setTab('utility')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
              </svg>
              Utility Bills
            </button>
            <button
              role="tab" aria-selected={tab === 'insurance'}
              className={`bills-tab${tab === 'insurance' ? ' bills-tab--active' : ''}`}
              onClick={() => setTab('insurance')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>
              </svg>
              Insurance
            </button>
            <button
              role="tab" aria-selected={tab === 'miscellaneous'}
              className={`bills-tab${tab === 'miscellaneous' ? ' bills-tab--active' : ''}`}
              onClick={() => setTab('miscellaneous')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>
                <line x1="12" y1="9" x2="12" y2="7"/><line x1="12" y1="15" x2="12" y2="17"/>
                <line x1="9" y1="12" x2="7" y2="12"/><line x1="15" y1="12" x2="17" y2="12"/>
              </svg>
              Miscellaneous
            </button>
          </div>

          {/* ── List card ── */}
          <div className="bills-list-card">
            <div className="bills-list-header">
              <div>
                <h2 className="bills-list-title">
                  {tab === 'utility' ? 'Utility Bills' : tab === 'insurance' ? 'Insurance Policies' : 'Miscellaneous Services'}
                </h2>
                <p className="bills-list-meta">
                  {loading ? 'Loading…' : tabBills.length === 0
                    ? `No ${nounPl} added yet`
                    : `${tabBills.length} ${tabBills.length === 1 ? noun : nounPl}`}
                </p>
              </div>
              <button className="cal-add-btn" onClick={openAdd}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Add {noun}
              </button>
            </div>

            {!loading && tabBills.length === 0 && (
              <div className="bills-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  {tab === 'utility'
                    ? <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
                    : tab === 'insurance'
                      ? <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                      : <><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></>}
                </svg>
                <p>No {nounPl} added yet.</p>
                <p>Click <strong>Add {noun}</strong> to get started.</p>
              </div>
            )}

            {tabBills.length > 0 && (
              <ul className="bills-list">
                {tabBills.map(bill => {
                  if (bill.category === 'miscellaneous') {
                    const cost = formatCost(bill.cost, bill.cost_period);
                    return (
                      <li key={bill.id} className="bill-item">
                        <div className="bill-item__main">
                          <div className="bill-item__top-row">
                            <div className="bill-item__identity">
                              <span className="bill-item__provider">{bill.provider_name}</span>
                              {bill.type && (
                                <span className="bill-type-badge bill-type-badge--misc-type">{bill.type}</span>
                              )}
                            </div>
                            <span className="bill-status bill-status--neutral">
                              {getFreqLabel(bill.cost_period)}
                            </span>
                          </div>

                          <div className="bill-item__detail-row">
                            {cost && <span className="bill-item__cost">{cost}</span>}
                            {bill.payment_day && (
                              <span className="bill-item__account">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                                </svg>
                                Pays: {bill.payment_day}
                              </span>
                            )}
                          </div>

                          {bill.notes && (
                            <p className="bill-item__notes">{bill.notes}</p>
                          )}
                        </div>

                        {confirmDeleteId !== bill.id ? (
                          <div className="bill-item__actions">
                            <button className="ghost-btn" onClick={() => openEdit(bill)}>Edit</button>
                            <button className="ghost-btn ghost-btn--danger" onClick={() => setConfirmDeleteId(bill.id)}>Delete</button>
                          </div>
                        ) : (
                          <div className="cal-delete-confirm">
                            <p>Delete <strong>{bill.provider_name}</strong>? This cannot be undone.</p>
                            <div className="cal-delete-confirm__actions">
                              <button className="edit-btn edit-btn--danger" onClick={() => handleDelete(bill.id)} disabled={deleting}>
                                {deleting ? 'Deleting…' : 'Yes, delete'}
                              </button>
                              <button className="edit-btn edit-btn--cancel" onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  }

                  /* Utility / Insurance */
                  const status = getRenewalStatus(bill.renewal_date);
                  const cost   = formatCost(bill.cost, bill.cost_period);
                  return (
                    <li key={bill.id} className="bill-item">
                      <div className="bill-item__main">
                        <div className="bill-item__top-row">
                          <div className="bill-item__identity">
                            <span className={`bill-type-badge bill-type-badge--${bill.type}`}>
                              {getTypeLabel(bill.type)}
                            </span>
                            <span className="bill-item__provider">{bill.provider_name}</span>
                          </div>
                          <span className={`bill-status bill-status--${status.variant}`}>
                            {status.variant === 'red' && status.label !== 'Overdue' && (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                              </svg>
                            )}
                            {status.label}
                          </span>
                        </div>

                        <div className="bill-item__detail-row">
                          {cost && <span className="bill-item__cost">{cost}</span>}
                          {bill.account_number && (
                            <span className="bill-item__account">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>
                              </svg>
                              {bill.account_number}
                            </span>
                          )}
                        </div>

                        {bill.notes && (
                          <p className="bill-item__notes">{bill.notes}</p>
                        )}
                      </div>

                      {confirmDeleteId !== bill.id ? (
                        <div className="bill-item__actions">
                          <button className="ghost-btn" onClick={() => openEdit(bill)}>Edit</button>
                          <button className="ghost-btn ghost-btn--danger" onClick={() => setConfirmDeleteId(bill.id)}>Delete</button>
                        </div>
                      ) : (
                        <div className="cal-delete-confirm">
                          <p>Delete <strong>{bill.provider_name}</strong>? This cannot be undone.</p>
                          <div className="cal-delete-confirm__actions">
                            <button className="edit-btn edit-btn--danger" onClick={() => handleDelete(bill.id)} disabled={deleting}>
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
          aria-label={modalTitle()}
        >
          <div className="cal-modal">
            <div className="cal-modal__header">
              <h2 className="cal-modal__title">{modalTitle()}</h2>
              <button className="cal-modal__close" onClick={closeForm} aria-label="Close">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {formError && <div className="cal-form-error" role="alert">{formError}</div>}

            <form className="cal-form" onSubmit={handleSave} noValidate>

              {/* ── Miscellaneous form ── */}
              {tab === 'miscellaneous' ? (
                <>
                  <div className="cal-form__field">
                    <label className="cal-form__label" htmlFor="f-provider">
                      Person / service name <span className="cal-form__req">*</span>
                    </label>
                    <input
                      id="f-provider" className="cal-form__input" type="text"
                      placeholder="e.g. Bob's Garden Services"
                      value={form.provider_name}
                      onChange={e => setField('provider_name', e.target.value)}
                      autoFocus required
                    />
                  </div>

                  <div className="cal-form__row">
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-misc-type">Type of service (optional)</label>
                      <input
                        id="f-misc-type" className="cal-form__input" type="text"
                        placeholder="e.g. Gardening, Cleaning…"
                        value={form.type}
                        onChange={e => setField('type', e.target.value)}
                      />
                    </div>
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-freq">Frequency</label>
                      <select
                        id="f-freq" className="cal-form__input"
                        value={form.cost_period}
                        onChange={e => setField('cost_period', e.target.value)}
                      >
                        {FREQUENCY_OPTIONS.map(f => (
                          <option key={f.value} value={f.value}>{f.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="cal-form__row">
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-cost">Cost (optional)</label>
                      <input
                        id="f-cost" className="cal-form__input"
                        type="number" min="0" step="0.01" placeholder="0.00"
                        value={form.cost}
                        onChange={e => setField('cost', e.target.value)}
                      />
                    </div>
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-payment-day">Usual payment day (optional)</label>
                      <input
                        id="f-payment-day" className="cal-form__input" type="text"
                        placeholder="e.g. Every Friday, 1st of month"
                        value={form.payment_day}
                        onChange={e => setField('payment_day', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="cal-form__field">
                    <label className="cal-form__label" htmlFor="f-notes">Notes (optional)</label>
                    <textarea
                      id="f-notes" className="cal-form__input cal-form__textarea"
                      rows={3} placeholder="Any additional details…"
                      value={form.notes}
                      onChange={e => setField('notes', e.target.value)}
                    />
                  </div>
                </>
              ) : (
                /* ── Utility / Insurance form ── */
                <>
                  <div className="cal-form__row">
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-type">Type</label>
                      <select id="f-type" className="cal-form__input" value={form.type} onChange={e => setField('type', e.target.value)}>
                        {typesForCat(tab).map(t => (
                          <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-provider">
                        Provider name <span className="cal-form__req">*</span>
                      </label>
                      <input
                        id="f-provider" className="cal-form__input" type="text"
                        placeholder={tab === 'utility' ? 'e.g. EDF Energy' : 'e.g. Aviva'}
                        value={form.provider_name}
                        onChange={e => setField('provider_name', e.target.value)}
                        autoFocus required
                      />
                    </div>
                  </div>

                  <div className="cal-form__row">
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-cost">Cost (optional)</label>
                      <div className="bills-cost-row">
                        <input
                          id="f-cost" className="cal-form__input bills-cost-input"
                          type="number" min="0" step="0.01" placeholder="0.00"
                          value={form.cost}
                          onChange={e => setField('cost', e.target.value)}
                        />
                        <div className="bills-period-toggle" role="group" aria-label="Cost period">
                          <button
                            type="button"
                            className={`period-btn${form.cost_period === 'monthly' ? ' period-btn--active' : ''}`}
                            onClick={() => setField('cost_period', 'monthly')}
                          >/ mo</button>
                          <button
                            type="button"
                            className={`period-btn${form.cost_period === 'annual' ? ' period-btn--active' : ''}`}
                            onClick={() => setField('cost_period', 'annual')}
                          >/ yr</button>
                        </div>
                      </div>
                    </div>
                    <div className="cal-form__field">
                      <label className="cal-form__label" htmlFor="f-renewal">Renewal date (optional)</label>
                      <input
                        id="f-renewal" className="cal-form__input" type="date"
                        value={form.renewal_date}
                        onChange={e => setField('renewal_date', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="cal-form__field">
                    <label className="cal-form__label" htmlFor="f-account">Account number (optional)</label>
                    <input
                      id="f-account" className="cal-form__input" type="text"
                      placeholder="e.g. 1234-5678"
                      value={form.account_number}
                      onChange={e => setField('account_number', e.target.value)}
                    />
                  </div>

                  <div className="cal-form__field">
                    <label className="cal-form__label" htmlFor="f-notes">Notes (optional)</label>
                    <textarea
                      id="f-notes" className="cal-form__input cal-form__textarea"
                      rows={3} placeholder="Any additional details…"
                      value={form.notes}
                      onChange={e => setField('notes', e.target.value)}
                    />
                  </div>
                </>
              )}

              <div className="cal-form__actions">
                <button type="button" className="cal-form__cancel" onClick={closeForm}>Cancel</button>
                <button type="submit" className="cal-form__submit" disabled={saving || !form.provider_name.trim()}>
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
