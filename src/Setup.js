import { useState } from 'react';
import { supabase } from './supabaseClient';
import './Setup.css';

const MAX_RELATIVES = 4;

function Spinner() {
  return (
    <svg className="setup-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="var(--color-teal-300)" strokeWidth="3" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="var(--color-white)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export default function Setup({ userId, onComplete }) {
  const [step, setStep] = useState(1); // 1 = your name, 2 = relatives
  const [userName, setUserName] = useState('');
  const [relatives, setRelatives] = useState([{ name: '' }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /* ── Step 1 handlers ── */
  function handleNameContinue(e) {
    e.preventDefault();
    if (userName.trim()) setStep(2);
  }

  /* ── Step 2 handlers ── */
  function updateRelative(index, value) {
    setRelatives(prev => prev.map((r, i) => i === index ? { name: value } : r));
  }

  function addRelative() {
    if (relatives.length < MAX_RELATIVES) {
      setRelatives(prev => [...prev, { name: '' }]);
    }
  }

  function removeRelative(index) {
    if (relatives.length > 1) {
      setRelatives(prev => prev.filter((_, i) => i !== index));
    }
  }

  const filledRelatives = relatives.filter(r => r.name.trim());
  const canSave = filledRelatives.length > 0;

  async function handleSave(e) {
    e.preventDefault();
    if (!canSave) return;
    setError('');
    setLoading(true);

    try {
      // Save profile
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert({ id: userId, name: userName.trim() });
      if (profileError) throw profileError;

      // Save relatives (only filled-in names, in order)
      const relativeRows = filledRelatives.map((r, i) => ({
        user_id: userId,
        name: r.name.trim(),
        sort_order: i,
      }));
      const { data: savedRelatives, error: relativesError } = await supabase
        .from('relatives')
        .insert(relativeRows)
        .select();
      if (relativesError) throw relativesError;

      onComplete({ id: userId, name: userName.trim() }, savedRelatives);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="setup-shell">
      <div className="setup-card">
        {/* Brand */}
        <div className="setup-brand">
          <svg className="setup-brand__logo" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="16" fill="#3B82A0" />
            <path d="M16 8c-2.5 0-4.5 2-4.5 4.5 0 4 4.5 9.5 4.5 9.5s4.5-5.5 4.5-9.5C20.5 10 18.5 8 16 8z" fill="white" opacity="0.9"/>
            <circle cx="16" cy="12.5" r="1.5" fill="#3B82A0" />
          </svg>
          <span className="setup-brand__name">CareCircle</span>
        </div>

        {/* Step indicator */}
        <div className="setup-steps" aria-label="Setup progress">
          <div className={`setup-step ${step >= 1 ? 'setup-step--done' : ''}`}>
            <span className="setup-step__dot">{step > 1 ? '✓' : '1'}</span>
            <span className="setup-step__label">Your name</span>
          </div>
          <div className="setup-step__line" />
          <div className={`setup-step ${step >= 2 ? 'setup-step--done' : 'setup-step--upcoming'}`}>
            <span className="setup-step__dot">2</span>
            <span className="setup-step__label">Who you care for</span>
          </div>
        </div>

        {error && (
          <div className="setup-error" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            {error}
          </div>
        )}

        {/* ── Step 1: Your name ── */}
        {step === 1 && (
          <form className="setup-form" onSubmit={handleNameContinue}>
            <div className="setup-form__heading">
              <h1 className="setup-heading">Welcome to CareCircle</h1>
              <p className="setup-subheading">Let's personalise your experience. What's your name?</p>
            </div>
            <div className="setup-field">
              <label className="setup-label" htmlFor="setup-username">Your first name</label>
              <input
                id="setup-username"
                className="setup-input"
                type="text"
                placeholder="e.g. Cameron"
                value={userName}
                onChange={e => setUserName(e.target.value)}
                autoFocus
                required
              />
            </div>
            <button className="setup-btn" type="submit" disabled={!userName.trim()}>
              Continue
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </form>
        )}

        {/* ── Step 2: Relatives ── */}
        {step === 2 && (
          <form className="setup-form" onSubmit={handleSave}>
            <div className="setup-form__heading">
              <h1 className="setup-heading">Who are you caring for?</h1>
              <p className="setup-subheading">
                Add up to {MAX_RELATIVES} relatives. You can add or change these later.
              </p>
            </div>

            <div className="setup-relatives">
              {relatives.map((rel, i) => (
                <div key={i} className="setup-relative-row">
                  <label className="setup-label" htmlFor={`rel-${i}`}>
                    Relative {i + 1}
                  </label>
                  <div className="setup-relative-input-row">
                    <input
                      id={`rel-${i}`}
                      className="setup-input"
                      type="text"
                      placeholder="e.g. Margaret Tripp"
                      value={rel.name}
                      onChange={e => updateRelative(i, e.target.value)}
                      autoFocus={i === relatives.length - 1 && i > 0}
                    />
                    {relatives.length > 1 && (
                      <button
                        type="button"
                        className="setup-remove-btn"
                        onClick={() => removeRelative(i)}
                        aria-label={`Remove relative ${i + 1}`}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {relatives.length < MAX_RELATIVES && (
                <button type="button" className="setup-add-btn" onClick={addRelative}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  Add another relative
                </button>
              )}
            </div>

            <div className="setup-form__actions">
              <button type="button" className="setup-btn setup-btn--ghost" onClick={() => setStep(1)}>
                Back
              </button>
              <button className="setup-btn" type="submit" disabled={!canSave || loading}>
                {loading ? <Spinner /> : null}
                {loading ? 'Saving…' : 'Go to dashboard'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
