import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from './supabaseClient';
import './DocumentVault.css';

/* ─── Constants ──────────────────────────────────────────────── */
export const DOC_CATEGORIES = [
  { value: 'medical',       label: 'Medical' },
  { value: 'legal',         label: 'Legal' },
  { value: 'financial',     label: 'Financial' },
  { value: 'insurance',     label: 'Insurance' },
  { value: 'prescriptions', label: 'Prescriptions' },
  { value: 'other',         label: 'Other' },
];

/* ─── Helpers ────────────────────────────────────────────────── */
function formatFileSize(bytes) {
  if (!bytes) return null;
  if (bytes < 1024)             return `${bytes} B`;
  if (bytes < 1024 * 1024)      return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function getCatLabel(value) {
  return DOC_CATEGORIES.find(c => c.value === value)?.label ?? value;
}

function isImage(mimeType) {
  return mimeType?.startsWith('image/');
}

/* ─── File type icon ─────────────────────────────────────────── */
function FileIcon({ mimeType }) {
  if (isImage(mimeType)) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
        <polyline points="21 15 16 10 5 21"/>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/>
    </svg>
  );
}

/* ─── DocumentVault ──────────────────────────────────────────── */
export default function DocumentVault({ session, relative, onBack }) {
  const [docs,      setDocs]      = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [filterCat, setFilterCat] = useState('all');

  const [showForm,  setShowForm]  = useState(false);
  const [form,      setForm]      = useState({ name: '', category: 'medical', description: '', file: null });
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting,        setDeleting]        = useState(false);
  const [viewingId,       setViewingId]       = useState(null);

  const fileInputRef = useRef(null);

  /* ── Load ── */
  const loadDocs = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('documents')
      .select('*')
      .eq('relative_id', relative.id)
      .order('created_at', { ascending: false });
    setDocs(data || []);
    setLoading(false);
  }, [relative.id]);

  useEffect(() => { loadDocs(); }, [loadDocs]);

  const filteredDocs = filterCat === 'all'
    ? docs
    : docs.filter(d => d.category === filterCat);

  /* ── Form ── */
  function openAdd() {
    setForm({ name: '', category: 'medical', description: '', file: null });
    setFormError('');
    setShowForm(true);
    setConfirmDeleteId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function closeForm() {
    setShowForm(false);
    setFormError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function setField(key, val) { setForm(f => ({ ...f, [key]: val })); }

  async function handleUpload(e) {
    e.preventDefault();
    if (!form.name.trim()) { setFormError('Please enter a document name.'); return; }
    if (!form.file)        { setFormError('Please select a file to upload.'); return; }

    const file = form.file;
    if (file.size > 20 * 1024 * 1024) { setFormError('File exceeds 20 MB limit.'); return; }

    setUploading(true);
    setFormError('');

    const safeName    = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${session.user.id}/${relative.id}/${Date.now()}-${safeName}`;
    let   uploadedToStorage = false;

    try {
      const { error: storageErr } = await supabase.storage
        .from('documents')
        .upload(storagePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });

      if (storageErr) {
        setFormError(`Storage upload failed: ${storageErr.message}`);
        return;
      }

      uploadedToStorage = true;

      const { error: dbErr } = await supabase.from('documents').insert({
        user_id:     session.user.id,
        relative_id: relative.id,
        name:        form.name.trim(),
        category:    form.category,
        description: form.description.trim() || null,
        file_path:   storagePath,
        file_name:   file.name,
        file_size:   file.size,
        mime_type:   file.type || null,
      });

      if (dbErr) {
        await supabase.storage.from('documents').remove([storagePath]);
        setFormError(`Could not save document: ${dbErr.message}`);
        return;
      }

      closeForm();
      await loadDocs();
    } catch (err) {
      if (uploadedToStorage) {
        await supabase.storage.from('documents').remove([storagePath]).catch(() => {});
      }
      setFormError(`Unexpected error: ${err?.message ?? 'Please try again.'}`);
    } finally {
      setUploading(false);
    }
  }

  async function handleView(doc) {
    setViewingId(doc.id);
    const { data, error } = await supabase.storage
      .from('documents')
      .createSignedUrl(doc.file_path, 3600);
    setViewingId(null);
    if (error) { alert('Could not open document: ' + error.message); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function handleDelete(doc) {
    setDeleting(true);
    await supabase.storage.from('documents').remove([doc.file_path]);
    await supabase.from('documents').delete().eq('id', doc.id);
    setConfirmDeleteId(null);
    setDeleting(false);
    await loadDocs();
  }

  /* ── Category counts for filter bar ── */
  const catCounts = {};
  for (const d of docs) {
    catCounts[d.category] = (catCounts[d.category] || 0) + 1;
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
                <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
              </svg>
            </button>
            <span className="navbar__name">Document Vault</span>
          </div>
          <div className="cal-navbar-rel">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
            </svg>
            <span>{relative.name}</span>
          </div>
        </div>
      </nav>

      <main className="main">
        <div className="main__inner docs-page">

          {/* ── Category filter bar ── */}
          <div className="docs-filter-bar" role="tablist" aria-label="Filter by category">
            <button
              role="tab" aria-selected={filterCat === 'all'}
              className={`docs-filter-chip${filterCat === 'all' ? ' docs-filter-chip--active' : ''}`}
              onClick={() => setFilterCat('all')}
            >
              All
              {docs.length > 0 && <span className="docs-filter-count">{docs.length}</span>}
            </button>
            {DOC_CATEGORIES.map(cat => {
              const count = catCounts[cat.value] || 0;
              if (count === 0 && filterCat !== cat.value) return null;
              return (
                <button
                  key={cat.value}
                  role="tab" aria-selected={filterCat === cat.value}
                  className={`docs-filter-chip${filterCat === cat.value ? ' docs-filter-chip--active' : ''}`}
                  onClick={() => setFilterCat(cat.value)}
                >
                  {cat.label}
                  {count > 0 && <span className="docs-filter-count">{count}</span>}
                </button>
              );
            })}
          </div>

          {/* ── Document list card ── */}
          <div className="docs-list-card">
            <div className="docs-list-header">
              <div>
                <h2 className="docs-list-title">
                  {filterCat === 'all' ? 'All Documents' : getCatLabel(filterCat)}
                </h2>
                <p className="docs-list-meta">
                  {loading ? 'Loading…' : filteredDocs.length === 0
                    ? 'No documents here yet'
                    : `${filteredDocs.length} document${filteredDocs.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <button className="cal-add-btn" onClick={openAdd}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Upload document
              </button>
            </div>

            {!loading && filteredDocs.length === 0 && (
              <div className="docs-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                  <line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/>
                </svg>
                {filterCat === 'all' ? (
                  <>
                    <p>No documents uploaded yet.</p>
                    <p>Click <strong>Upload document</strong> to get started.</p>
                  </>
                ) : (
                  <>
                    <p>No {getCatLabel(filterCat).toLowerCase()} documents yet.</p>
                    <p>Click <strong>Upload document</strong> to add one.</p>
                  </>
                )}
              </div>
            )}

            {filteredDocs.length > 0 && (
              <ul className="docs-list">
                {filteredDocs.map(doc => (
                  <li key={doc.id} className="doc-item">
                    <div className="doc-item__icon">
                      <FileIcon mimeType={doc.mime_type} />
                    </div>

                    <div className="doc-item__body">
                      <div className="doc-item__top-row">
                        <div className="doc-item__identity">
                          <span className="doc-item__name">{doc.name}</span>
                          <span className={`doc-cat-badge doc-cat-badge--${doc.category}`}>
                            {getCatLabel(doc.category)}
                          </span>
                        </div>
                      </div>

                      <div className="doc-item__meta">
                        <span>{formatUploadDate(doc.created_at)}</span>
                        {doc.file_size && (
                          <><span className="doc-item__meta-sep">·</span><span>{formatFileSize(doc.file_size)}</span></>
                        )}
                        <span className="doc-item__meta-sep">·</span>
                        <span className="doc-item__filetype">
                          {isImage(doc.mime_type) ? 'Image' : 'PDF'}
                        </span>
                      </div>

                      {doc.description && (
                        <p className="doc-item__desc">{doc.description}</p>
                      )}

                      {confirmDeleteId !== doc.id ? (
                        <div className="doc-item__actions">
                          <button
                            className="ghost-btn"
                            onClick={() => handleView(doc)}
                            disabled={viewingId === doc.id}
                          >
                            {viewingId === doc.id ? 'Opening…' : 'View'}
                          </button>
                          <button
                            className="ghost-btn ghost-btn--danger"
                            onClick={() => setConfirmDeleteId(doc.id)}
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <div className="cal-delete-confirm">
                          <p>Delete <strong>{doc.name}</strong>? This cannot be undone.</p>
                          <div className="cal-delete-confirm__actions">
                            <button
                              className="edit-btn edit-btn--danger"
                              onClick={() => handleDelete(doc)}
                              disabled={deleting}
                            >
                              {deleting ? 'Deleting…' : 'Yes, delete'}
                            </button>
                            <button className="edit-btn edit-btn--cancel" onClick={() => setConfirmDeleteId(null)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>

      {/* ── Upload modal ── */}
      {showForm && (
        <div
          className="cal-overlay"
          onClick={e => { if (e.target === e.currentTarget) closeForm(); }}
          role="dialog" aria-modal="true"
          aria-label="Upload document"
        >
          <div className="cal-modal">
            <div className="cal-modal__header">
              <h2 className="cal-modal__title">Upload document</h2>
              <button className="cal-modal__close" onClick={closeForm} aria-label="Close">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {formError && <div className="cal-form-error" role="alert">{formError}</div>}

            <form className="cal-form" onSubmit={handleUpload} noValidate>

              <div className="cal-form__row">
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-docname">
                    Document name <span className="cal-form__req">*</span>
                  </label>
                  <input
                    id="f-docname" className="cal-form__input" type="text"
                    placeholder="e.g. Hospital discharge summary"
                    value={form.name}
                    onChange={e => setField('name', e.target.value)}
                    autoFocus required
                  />
                </div>
                <div className="cal-form__field">
                  <label className="cal-form__label" htmlFor="f-cat">Category</label>
                  <select
                    id="f-cat" className="cal-form__input"
                    value={form.category}
                    onChange={e => setField('category', e.target.value)}
                  >
                    {DOC_CATEGORIES.map(c => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cal-form__field">
                <label className="cal-form__label" htmlFor="f-desc">Description (optional)</label>
                <textarea
                  id="f-desc" className="cal-form__input cal-form__textarea"
                  rows={2} placeholder="Brief description of the document…"
                  value={form.description}
                  onChange={e => setField('description', e.target.value)}
                />
              </div>

              <div className="cal-form__field">
                <label className="cal-form__label">
                  File <span className="cal-form__req">*</span>
                </label>
                <div
                  className={`docs-upload-area${form.file ? ' docs-upload-area--has-file' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => {
                    e.preventDefault();
                    const file = e.dataTransfer.files[0];
                    if (file) setField('file', file);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/*"
                    className="docs-upload-input"
                    onChange={e => setField('file', e.target.files[0] || null)}
                  />
                  {form.file ? (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
                      </svg>
                      <div className="docs-upload-area__text">
                        <span className="docs-upload-area__filename">{form.file.name}</span>
                        <span className="docs-upload-area__hint">{formatFileSize(form.file.size)} — click to change</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>
                        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
                      </svg>
                      <div className="docs-upload-area__text">
                        <span className="docs-upload-area__prompt">Click to select or drag and drop</span>
                        <span className="docs-upload-area__hint">PDF or image · max 20 MB</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="cal-form__actions">
                <button type="button" className="cal-form__cancel" onClick={closeForm} disabled={uploading}>
                  Cancel
                </button>
                <button
                  type="submit" className="cal-form__submit"
                  disabled={uploading || !form.name.trim() || !form.file}
                >
                  {uploading ? 'Uploading…' : 'Upload document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
