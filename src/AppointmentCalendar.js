import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import './AppointmentCalendar.css';

/* ─── Constants ──────────────────────────────────────────────── */
export const APPT_TYPES = [
  { value: 'gp',         label: 'GP / General Practice' },
  { value: 'specialist', label: 'Specialist' },
  { value: 'dentist',    label: 'Dentist' },
  { value: 'optician',   label: 'Optician' },
  { value: 'physio',     label: 'Physiotherapy' },
  { value: 'hospital',   label: 'Hospital' },
  { value: 'other',      label: 'Other' },
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

/* ─── Helpers ────────────────────────────────────────────────── */
function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayISO() { return toISO(new Date()); }

export function formatApptTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function formatDisplayDate(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
}

function getCalendarGrid(year, month) {
  const first = new Date(year, month, 1);
  const last  = new Date(year, month + 1, 0);
  const startOffset = (first.getDay() + 6) % 7; // Mon = 0

  const days = [];
  for (let i = startOffset; i > 0; i--)
    days.push({ date: new Date(year, month, 1 - i), inMonth: false });
  for (let d = 1; d <= last.getDate(); d++)
    days.push({ date: new Date(year, month, d), inMonth: true });
  const tail = (7 - (days.length % 7)) % 7;
  for (let i = 1; i <= tail; i++)
    days.push({ date: new Date(year, month + 1, i), inMonth: false });

  return days;
}

const EMPTY_FORM = {
  type: 'gp', practitioner_name: '', location: '', date: '', time: '', notes: '',
};

/* ─── AppointmentCalendar ────────────────────────────────────── */
export default function AppointmentCalendar({ session, relative, onBack }) {
  const today = todayISO();
  const now   = new Date();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading]           = useState(true);
  const [viewYear, setViewYear]         = useState(now.getFullYear());
  const [viewMonth, setViewMonth]       = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);

  // Form
  const [showForm, setShowForm]     = useState(false);
  const [editingId, setEditingId]   = useState(null);
  const [form, setForm]             = useState(EMPTY_FORM);
  const [saving, setSaving]         = useState(false);
  const [formError, setFormError]   = useState('');

  // Delete
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting]               = useState(false);

  /* ── Data loading ── */
  const loadAppointments = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('appointments')
      .select('*')
      .eq('relative_id', relative.id)
      .order('date')
      .order('time', { nullsFirst: false });
    setAppointments(data || []);
    setLoading(false);
  }, [relative.id]);

  useEffect(() => { loadAppointments(); }, [loadAppointments]);

  /* ── Derived data ── */
  const apptsByDate = {};
  for (const a of appointments) {
    if (!apptsByDate[a.date]) apptsByDate[a.date] = [];
    apptsByDate[a.date].push(a);
  }
  const selectedAppts = apptsByDate[selectedDate] || [];
  const calDays = getCalendarGrid(viewYear, viewMonth);

  /* ── Month nav ── */
  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  /* ── Form handlers ── */
  function openAdd() {
    setForm({ ...EMPTY_FORM, date: selectedDate });
    setEditingId(null);
    setFormError('');
    setShowForm(true);
  }

  function openEdit(appt) {
    setForm({
      type: appt.type,
      practitioner_name: appt.practitioner_name || '',
      location: appt.location || '',
      date: appt.date,
      time: appt.time ? appt.time.slice(0, 5) : '',
      notes: appt.notes || '',
    });
    setEditingId(appt.id);
    setFormError('');
    setShowForm(true);
    setConfirmDeleteId(null);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
  }

  function setField(key, val) {
    setForm(f => ({ ...f, [key]: val }));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.date) { setFormError('Please select a date.'); return; }
    setSaving(true);
    setFormError('');

    // Mutable fields — safe to set on both insert and update
    const fields = {
      type:              form.type,
      practitioner_name: form.practitioner_name.trim() || null,
      location:          form.location.trim() || null,
      date:              form.date,
      time:              form.time || null,
      notes:             form.notes.trim() || null,
    };

    const { error } = editingId
      ? await supabase.from('appointments').update(fields).eq('id', editingId)
      : await supabase.from('appointments').insert({
          ...fields,
          user_id:     session.user.id,  // ownership — insert only
          relative_id: relative.id,      // FK — insert only
        });

    if (error) {
      setFormError(error.message);
    } else {
      setSelectedDate(form.date);
      closeForm();
      await loadAppointments();
    }
    setSaving(false);
  }

  async function handleDelete(id) {
    setDeleting(true);
    await supabase.from('appointments').delete().eq('id', id);
    setConfirmDeleteId(null);
    setDeleting(false);
    await loadAppointments();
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
            <span className="navbar__name">Appointments</span>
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
        <div className="main__inner cal-page">

          {/* ── Month navigation ── */}
          <div className="cal-header">
            <button className="cal-arrow" onClick={prevMonth} aria-label="Previous month">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <h2 className="cal-month-title">{MONTH_NAMES[viewMonth]} {viewYear}</h2>
            <button className="cal-arrow" onClick={nextMonth} aria-label="Next month">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>

          {/* ── Calendar grid ── */}
          <div className="cal-grid-card">
            <div className="cal-weekdays">
              {WEEKDAYS.map(d => <span key={d} className="cal-weekday">{d}</span>)}
            </div>
            <div className="cal-days">
              {calDays.map(({ date, inMonth }, i) => {
                const iso      = toISO(date);
                const isToday  = iso === today;
                const isSel    = iso === selectedDate;
                const count    = (apptsByDate[iso] || []).length;
                return (
                  <button
                    key={i}
                    className={[
                      'cal-day',
                      !inMonth ? 'cal-day--out'      : '',
                      isToday  ? 'cal-day--today'    : '',
                      isSel    ? 'cal-day--selected' : '',
                    ].filter(Boolean).join(' ')}
                    onClick={() => setSelectedDate(iso)}
                    aria-pressed={isSel}
                    aria-label={`${date.getDate()} ${MONTH_NAMES[date.getMonth()]}${count ? `, ${count} appointment${count > 1 ? 's' : ''}` : ''}`}
                  >
                    <span className="cal-day__num">{date.getDate()}</span>
                    {count > 0 && (
                      <span className="cal-day__dots">
                        {Array.from({ length: Math.min(count, 3) }).map((_, j) => (
                          <span key={j} className="cal-day__dot" aria-hidden="true" />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Day panel ── */}
          <div className="cal-day-panel">
            <div className="cal-day-panel__header">
              <div>
                <h3 className="cal-day-panel__date">{formatDisplayDate(selectedDate)}</h3>
                <p className="cal-day-panel__meta">
                  {loading
                    ? 'Loading…'
                    : selectedAppts.length === 0
                      ? 'No appointments scheduled'
                      : `${selectedAppts.length} appointment${selectedAppts.length > 1 ? 's' : ''}`}
                </p>
              </div>
              <button className="cal-add-btn" onClick={openAdd}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Add appointment
              </button>
            </div>

            {selectedAppts.length > 0 && (
              <ul className="cal-appt-list">
                {selectedAppts.map(appt => (
                  <li key={appt.id} className="cal-appt-item">
                    <div className="cal-appt-item__top">
                      <div className="cal-appt-item__badges">
                        <span className={`cal-type-badge cal-type-badge--${appt.type}`}>
                          {APPT_TYPES.find(t => t.value === appt.type)?.label ?? appt.type}
                        </span>
                        {appt.time && (
                          <span className="cal-appt-time">{formatApptTime(appt.time)}</span>
                        )}
                      </div>
                      {confirmDeleteId !== appt.id && (
                        <div className="cal-appt-item__actions">
                          <button className="ghost-btn" onClick={() => openEdit(appt)}>Edit</button>
                          <button className="ghost-btn ghost-btn--danger" onClick={() => { setConfirmDeleteId(appt.id); }}>Delete</button>
                        </div>
                      )}
                    </div>

                    {(appt.practitioner_name || appt.location || appt.notes) && (
                      <div className="cal-appt-item__body">
                        {appt.practitioner_name && <p className="cal-appt-detail cal-appt-detail--name">{appt.practitioner_name}</p>}
                        {appt.location && (
                          <p className="cal-appt-detail">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                            </svg>
                            {appt.location}
                          </p>
                        )}
                        {appt.notes && <p className="cal-appt-detail cal-appt-detail--notes">{appt.notes}</p>}
                      </div>
                    )}

                    {confirmDeleteId === appt.id && (
                      <div className="cal-delete-confirm">
                        <p>Delete this appointment?</p>
                        <div className="cal-delete-confirm__actions">
                          <button className="edit-btn edit-btn--danger" onClick={() => handleDelete(appt.id)} disabled={deleting}>
                            {deleting ? 'Deleting…' : 'Yes, delete'}
                          </button>
                          <button className="edit-btn edit-btn--cancel" onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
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
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit appointment' : 'Add appointment'}
        >
          <div className="cal-modal">
            <div className="cal-modal__header">
              <h2 className="cal-modal__title">{editingId ? 'Edit appointment' : 'Add appointment'}</h2>
              <button className="cal-modal__close" onClick={closeForm} aria-label="Close">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {formError && <div className="cal-form-error" role="alert">{formError}</div>}

            <form className="cal-form" onSubmit={handleSave} noValidate>
              <div className="cal-form__row">
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-type">Appointment type</label>
                  <select id="f-type" className="cal-form__input" value={form.type} onChange={e => setField('type', e.target.value)}>
                    {APPT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-prac">Doctor / Practitioner</label>
                  <input id="f-prac" className="cal-form__input" type="text" placeholder="e.g. Dr. Patel"
                    value={form.practitioner_name} onChange={e => setField('practitioner_name', e.target.value)} />
                </div>
              </div>

              <div className="cal-form__row">
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-date">
                    Date <span className="cal-form__req">*</span>
                  </label>
                  <input id="f-date" className="cal-form__input" type="date" required
                    value={form.date} onChange={e => setField('date', e.target.value)} />
                </div>
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-time">Time</label>
                  <input id="f-time" className="cal-form__input" type="time"
                    value={form.time} onChange={e => setField('time', e.target.value)} />
                </div>
              </div>

              <div className="cal-form__field">
                <label className="cal-form__label" htmlFor="f-loc">Location / Clinic</label>
                <input id="f-loc" className="cal-form__input" type="text" placeholder="e.g. City Medical Centre"
                  value={form.location} onChange={e => setField('location', e.target.value)} />
              </div>

              <div className="cal-form__field">
                <label className="cal-form__label" htmlFor="f-notes">Notes</label>
                <textarea id="f-notes" className="cal-form__input cal-form__textarea" rows={3}
                  placeholder="Preparation, questions to ask, etc."
                  value={form.notes} onChange={e => setField('notes', e.target.value)} />
              </div>

              <div className="cal-form__actions">
                <button type="button" className="cal-form__cancel" onClick={closeForm}>Cancel</button>
                <button type="submit" className="cal-form__submit" disabled={saving || !form.date}>
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
