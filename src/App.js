import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import Auth from './Auth';
import Setup from './Setup';
import Settings from './Settings';
import AppointmentCalendar, { APPT_TYPES, formatApptTime } from './AppointmentCalendar';
import BillsPage, { UTILITY_TYPES, INSURANCE_TYPES } from './BillsPage';
import MedicationsPage from './MedicationsPage';
import DocumentVault from './DocumentVault';
import './App.css';

/* ─── Helpers ────────────────────────────────────────────────── */
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDateLabel(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/* ─── Bill type helpers ──────────────────────────────────────── */
const ALL_BILL_TYPES = [...UTILITY_TYPES, ...INSURANCE_TYPES];
function getBillTypeLabel(type) {
  return ALL_BILL_TYPES.find(t => t.value === type)?.label ?? type;
}

function formatShortDate(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ─── Loading screen ─────────────────────────────────────────── */
function LoadingScreen() {
  return (
    <div className="app-loading" aria-label="Loading">
      <svg className="app-loading__spinner" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" stroke="var(--color-teal-300)" strokeWidth="3" />
        <path d="M12 2a10 10 0 0 1 10 10" stroke="var(--color-teal-700)" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/* ─── Relative switcher ──────────────────────────────────────── */
function RelativeSwitcher({ relatives, selectedId, onChange }) {
  if (relatives.length <= 1) return null;
  return (
    <div className="relative-switcher" role="tablist" aria-label="Switch relative">
      {relatives.map(rel => (
        <button
          key={rel.id}
          role="tab"
          aria-selected={rel.id === selectedId}
          className={`relative-tab${rel.id === selectedId ? ' relative-tab--active' : ''}`}
          onClick={() => onChange(rel.id)}
        >
          {rel.name}
        </button>
      ))}
    </div>
  );
}

/* ─── Dashboard cards ────────────────────────────────────────── */
function DashboardCard({ card, onClick }) {
  return (
    <button className={`card card--${card.id}`} aria-label={`Open ${card.title}`} onClick={onClick}>
      <div className="card__icon">{card.icon}</div>
      <div className="card__body">
        <h2 className="card__title">{card.title}</h2>
        <p className="card__desc">{card.description}</p>
      </div>
      <div className="card__footer">
        <span className={`badge badge--${card.badgeType}`}>{card.badge}</span>
        <svg className="card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
        </svg>
      </div>
    </button>
  );
}

const BILLS_CARD_BASE = {
  id: 'bills',
  title: 'Bills & Renewals',
  description: 'Utility bills and insurance policies — track costs and stay ahead of renewals.',
  icon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
      <line x1="6" y1="15" x2="10" y2="15" />
    </svg>
  ),
};

const MEDS_CARD_BASE = {
  id: 'medications',
  title: 'Medication & Prescriptions',
  description: 'Track medications, dosage schedules, refill dates, and prescription history.',
  icon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z" />
      <line x1="12" y1="8" x2="12" y2="16" /><line x1="8" y1="12" x2="16" y2="12" />
    </svg>
  ),
};

const DOCS_CARD_BASE = {
  id: 'documents',
  title: 'Document Vault',
  description: 'Securely store and access important documents — medical records, legal forms, and IDs.',
  icon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" />
    </svg>
  ),
};

const CARD_DEFS = [
  {
    id: 'appointments',
    title: 'Appointment Calendar',
    description: 'Manage doctor visits, therapy sessions, and other appointments in one shared calendar.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
        <rect x="8" y="14" width="3" height="3" rx="0.5" />
      </svg>
    ),
    badge: 'View calendar', badgeType: 'info',
  },
];

/* ─── Dashboard ──────────────────────────────────────────────── */
function Dashboard({
  session, profile, relatives,
  selectedRelativeId, onChangeRelative,
  onSignOut, onOpenSettings, onOpenCalendar, onOpenBills, onOpenMeds, onOpenDocs,
}) {
  const selectedRelative = relatives.find(r => r.id === selectedRelativeId) || relatives[0];

  // Real appointments from Supabase for the summary bar
  const [upcomingAppts, setUpcomingAppts] = useState(null);

  const loadUpcoming = useCallback(async () => {
    if (!selectedRelative) return;
    const { data } = await supabase
      .from('appointments')
      .select('*')
      .eq('relative_id', selectedRelative.id)
      .gte('date', todayISO())
      .order('date')
      .order('time', { nullsFirst: false });
    setUpcomingAppts(data || []);
  }, [selectedRelative?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadUpcoming(); }, [loadUpcoming]);

  // Bills renewing within 6 weeks — badge count + action needed data
  const [billsDueSoon,       setBillsDueSoon]       = useState(null);
  const [upcomingBillActions, setUpcomingBillActions] = useState(null);

  const loadBillsData = useCallback(async () => {
    if (!selectedRelative) return;
    const { data } = await supabase
      .from('bills')
      .select('*')
      .eq('relative_id', selectedRelative.id)
      .in('category', ['utility', 'insurance'])
      .gte('renewal_date', todayISO())
      .lte('renewal_date', addDays(42))
      .order('renewal_date');
    const upcoming = data || [];
    setBillsDueSoon(upcoming.length);
    if (upcoming.length === 0) {
      setUpcomingBillActions({ date: null, bills: [] });
    } else {
      const nextDate = upcoming[0].renewal_date;
      setUpcomingBillActions({ date: nextDate, bills: upcoming.filter(b => b.renewal_date === nextDate) });
    }
  }, [selectedRelative?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadBillsData(); }, [loadBillsData]);

  // Medications with refill due within 7 days (incl. overdue)
  const [medsDueSoon,    setMedsDueSoon]    = useState(null);
  const [medsRefillSoon, setMedsRefillSoon] = useState(null);

  const loadMedsData = useCallback(async () => {
    if (!selectedRelative) return;
    const { data } = await supabase
      .from('medications')
      .select('*')
      .eq('relative_id', selectedRelative.id)
      .not('next_refill_date', 'is', null)
      .lte('next_refill_date', addDays(7))
      .order('next_refill_date');
    const meds = data || [];
    setMedsDueSoon(meds.length);
    setMedsRefillSoon(meds);
  }, [selectedRelative?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadMedsData(); }, [loadMedsData]);

  // Document count for the badge
  const [docsCount, setDocsCount] = useState(null);

  const loadDocsCount = useCallback(async () => {
    if (!selectedRelative) return;
    const { count } = await supabase
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('relative_id', selectedRelative.id);
    setDocsCount(count ?? 0);
  }, [selectedRelative?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadDocsCount(); }, [loadDocsCount]);

  // Find next date that has ≥1 appointment
  function getNextDayAppts() {
    if (!upcomingAppts || upcomingAppts.length === 0) return null;
    const byDate = {};
    for (const a of upcomingAppts) {
      if (!byDate[a.date]) byDate[a.date] = [];
      byDate[a.date].push(a);
    }
    const nextDate = Object.keys(byDate).sort()[0];
    return nextDate ? { date: nextDate, appts: byDate[nextDate] } : null;
  }

  const nextDay = getNextDayAppts();

  function apptSummaryLine(a) {
    const typeLabel = APPT_TYPES.find(t => t.value === a.type)?.label ?? a.type;
    return [typeLabel, a.practitioner_name].filter(Boolean).join(' — ');
  }

  return (
    <div className="app">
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
            <button className="navbar__btn navbar__btn--ghost" aria-label="Notifications">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span className="notification-dot" aria-hidden="true" />
            </button>
            <button className="navbar__avatar" aria-label="Open settings" title="Settings" onClick={onOpenSettings}>
              <span>{profile.name.slice(0, 1).toUpperCase()}</span>
            </button>
          </div>
        </div>
      </nav>

      <main className="main">
        <div className="main__inner">
          <header className="hero">
            <div className="hero__text">
              <h1 className="hero__title">{greeting()}, {profile.name}</h1>
              <p className="hero__subtitle">
                {selectedRelative
                  ? <>Here's the care admin overview for <strong>{selectedRelative.name}</strong>.</>
                  : "Here's your care admin overview."}
              </p>
            </div>
            <div className="hero__date">
              <span>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span>
            </div>
          </header>

          <RelativeSwitcher
            relatives={relatives}
            selectedId={selectedRelativeId}
            onChange={onChangeRelative}
          />

          <section className="dashboard" aria-label="Dashboard">
            <div className="dashboard__grid">
              <DashboardCard
                card={{
                  ...BILLS_CARD_BASE,
                  badge: billsDueSoon === null
                    ? '—'
                    : billsDueSoon === 0
                      ? 'All up to date'
                      : `${billsDueSoon} renewing soon`,
                  badgeType: billsDueSoon > 0 ? 'warning' : 'neutral',
                }}
                onClick={() => onOpenBills(selectedRelative?.id)}
              />
              <DashboardCard
                card={{
                  ...MEDS_CARD_BASE,
                  badge: medsDueSoon === null
                    ? '—'
                    : medsDueSoon === 0
                      ? 'All up to date'
                      : `${medsDueSoon} refill${medsDueSoon === 1 ? '' : 's'} due`,
                  badgeType: medsDueSoon > 0 ? 'warning' : 'neutral',
                }}
                onClick={() => onOpenMeds(selectedRelative?.id)}
              />
              <DashboardCard
                card={{
                  ...DOCS_CARD_BASE,
                  badge: docsCount === null
                    ? '—'
                    : docsCount === 0
                      ? 'No documents'
                      : `${docsCount} document${docsCount === 1 ? '' : 's'}`,
                  badgeType: 'neutral',
                }}
                onClick={() => onOpenDocs(selectedRelative?.id)}
              />
              {CARD_DEFS.map(card => (
                <DashboardCard
                  key={card.id}
                  card={card}
                  onClick={card.id === 'appointments' ? () => onOpenCalendar(selectedRelative?.id) : undefined}
                />
              ))}
            </div>
          </section>

          <section className="quick-summary" aria-label="Quick summary">
            {/* Real appointments from Supabase */}
            {upcomingAppts === null ? null : nextDay ? (
              <div className="summary-card summary-card--multi">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>
                <div className="summary-card__content">
                  <p className="summary-card__label">Appointments — {formatDateLabel(nextDay.date)}</p>
                  <ul className="summary-card__list">
                    {nextDay.appts.map((a, i) => (
                      <li key={i}>
                        {a.time && <span className="summary-card__time">{formatApptTime(a.time)}</span>}
                        <span className="summary-card__value">{apptSummaryLine(a)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="summary-card">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>
                <div>
                  <p className="summary-card__label">Appointments</p>
                  <p className="summary-card__value">No upcoming appointments</p>
                </div>
              </div>
            )}

            {/* Combined action needed: bills renewing + med refills */}
            {(() => {
              if (upcomingBillActions === null || medsRefillSoon === null) return null;
              const actionItems = [
                ...(upcomingBillActions.bills.map(b => ({
                  date: b.renewal_date,
                  text: `${b.provider_name} — ${getBillTypeLabel(b.type)} renewal`,
                }))),
                ...(medsRefillSoon.map(m => ({
                  date: m.next_refill_date,
                  text: `${m.name}${m.dosage ? ` ${m.dosage}` : ''} — refill due`,
                }))),
              ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));

              if (actionItems.length === 0) {
                return (
                  <div className="summary-card summary-card--ok">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                      <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                    <div>
                      <p className="summary-card__label">Action needed</p>
                      <p className="summary-card__value">Nothing urgent — you're on top of everything.</p>
                    </div>
                  </div>
                );
              }
              return (
                <div className="summary-card summary-card--alert summary-card--multi">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  <div className="summary-card__content">
                    <p className="summary-card__label">Action needed</p>
                    <ul className="summary-card__list">
                      {actionItems.map((item, i) => (
                        <li key={i}>
                          <span className="summary-card__time">{formatShortDate(item.date)}</span>
                          <span className="summary-card__value">{item.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })()}
          </section>
        </div>
      </main>
    </div>
  );
}

/* ─── App root ───────────────────────────────────────────────── */
function App() {
  const [session,             setSession]             = useState(undefined);
  const [profile,             setProfile]             = useState(undefined);
  const [relatives,           setRelatives]           = useState([]);
  const [selectedRelativeId,  setSelectedRelativeId]  = useState(null);
  const [page,                setPage]                = useState('dashboard');
  const [calRelativeId,       setCalRelativeId]       = useState(null);
  const [billsRelativeId,     setBillsRelativeId]     = useState(null);
  const [medsRelativeId,      setMedsRelativeId]      = useState(null);
  const [docsRelativeId,      setDocsRelativeId]      = useState(null);

  // Initialise selectedRelativeId once relatives load
  useEffect(() => {
    if (relatives.length > 0 && !selectedRelativeId) {
      setSelectedRelativeId(relatives[0].id);
    }
  }, [relatives, selectedRelativeId]);

  // Resolve auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (!session) {
        setProfile(undefined);
        setRelatives([]);
        setSelectedRelativeId(null);
        setPage('dashboard');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Load profile + relatives when session is available
  useEffect(() => {
    if (!session) return;
    async function loadUserData() {
      const [{ data: profileData }, { data: relativesData }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle(),
        supabase.from('relatives').select('*').eq('user_id', session.user.id).order('sort_order'),
      ]);
      setProfile(profileData || null);
      setRelatives(relativesData || []);
    }
    loadUserData();
  }, [session]);

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  function handleSetupComplete(newProfile, newRelatives) {
    setProfile(newProfile);
    setRelatives(newRelatives);
  }

  function handleOpenCalendar(relativeId) {
    setCalRelativeId(relativeId);
    setPage('appointments');
  }

  function handleOpenBills(relativeId) {
    setBillsRelativeId(relativeId);
    setPage('bills');
  }

  function handleOpenMeds(relativeId) {
    setMedsRelativeId(relativeId);
    setPage('medications');
  }

  function handleOpenDocs(relativeId) {
    setDocsRelativeId(relativeId);
    setPage('documents');
  }

  // ── Routing ──
  if (session === undefined || (session && profile === undefined)) return <LoadingScreen />;
  if (!session) return <Auth />;
  if (!profile || !profile.name || relatives.length === 0) {
    return <Setup userId={session.user.id} onComplete={handleSetupComplete} />;
  }

  const calRelative   = relatives.find(r => r.id === calRelativeId)   || relatives[0];
  const billsRelative = relatives.find(r => r.id === billsRelativeId) || relatives[0];
  const medsRelative  = relatives.find(r => r.id === medsRelativeId)  || relatives[0];
  const docsRelative  = relatives.find(r => r.id === docsRelativeId)  || relatives[0];

  if (page === 'documents') {
    return (
      <DocumentVault
        session={session}
        relative={docsRelative}
        onBack={() => setPage('dashboard')}
      />
    );
  }

  if (page === 'medications') {
    return (
      <MedicationsPage
        session={session}
        relative={medsRelative}
        onBack={() => setPage('dashboard')}
      />
    );
  }

  if (page === 'bills') {
    return (
      <BillsPage
        session={session}
        relative={billsRelative}
        onBack={() => setPage('dashboard')}
      />
    );
  }

  if (page === 'appointments') {
    return (
      <AppointmentCalendar
        session={session}
        relative={calRelative}
        onBack={() => setPage('dashboard')}
      />
    );
  }

  if (page === 'settings') {
    return (
      <Settings
        session={session}
        profile={profile}
        relatives={relatives}
        onUpdateProfile={setProfile}
        onUpdateRelatives={setRelatives}
        onSignOut={handleSignOut}
        onBack={() => setPage('dashboard')}
      />
    );
  }

  return (
    <Dashboard
      session={session}
      profile={profile}
      relatives={relatives}
      selectedRelativeId={selectedRelativeId || relatives[0]?.id}
      onChangeRelative={setSelectedRelativeId}
      onSignOut={handleSignOut}
      onOpenSettings={() => setPage('settings')}
      onOpenCalendar={handleOpenCalendar}
      onOpenBills={handleOpenBills}
      onOpenMeds={handleOpenMeds}
      onOpenDocs={handleOpenDocs}
    />
  );
}

export default App;
