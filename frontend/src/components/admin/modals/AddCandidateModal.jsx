import React, { useState, useEffect, useRef } from 'react';
import Modal from '../../common/Modal';
import { adminApi } from '../../../api/adminApi';
import { Upload, Image as ImageIcon, Sparkles, CheckCircle2 } from 'lucide-react';

export default function AddCandidateModal({
  isOpen,
  onClose,
  campuses = [],
  students = [],
  clubs = [],
  defaultCampus = 'Bengaluru Campus',
  defaultClubId = '',
  defaultPosition = 'President',
  onAddCandidate
}) {
  const [selectedCampus, setSelectedCampus] = useState('');
  const [studentId, setStudentId] = useState('');
  const [clubId, setClubId] = useState('');
  const [position, setPosition] = useState('President');
  const [imageUrl, setImageUrl] = useState('');
  const [manifesto, setManifesto] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  const wasOpenRef = useRef(false);

  // Initialize form fields ONLY once when modal transitions from closed to open
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      let matchedCampus = '';
      if (defaultCampus && campuses.some(c => c.name.toLowerCase() === defaultCampus.toLowerCase())) {
        matchedCampus = campuses.find(c => c.name.toLowerCase() === defaultCampus.toLowerCase()).name;
      } else if (campuses.length > 0) {
        matchedCampus = campuses[0].name;
      } else {
        matchedCampus = defaultCampus || '';
      }
      setSelectedCampus(matchedCampus);
      setStudentId('');
      setPosition(defaultPosition || 'President');
      setImageUrl('');
      setManifesto('');
      setUploadMessage('');
      setUploadError('');

      const campusClubs = clubs.filter(c => c.campus.toLowerCase() === (matchedCampus || '').toLowerCase());
      if (defaultClubId && campusClubs.some(c => c.id === defaultClubId)) {
        setClubId(defaultClubId);
      } else if (campusClubs.length > 0) {
        setClubId(campusClubs[0].id);
      } else {
        setClubId('');
      }
      wasOpenRef.current = true;
    } else if (!isOpen) {
      wasOpenRef.current = false;
    }
  }, [isOpen]);

  const handleCampusChange = (newCampus) => {
    setSelectedCampus(newCampus);
    setStudentId('');
    const campusClubs = clubs.filter(c => c.campus.toLowerCase() === newCampus.toLowerCase());
    setClubId(campusClubs.length > 0 ? campusClubs[0].id : '');
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadMessage('');
    setUploadError('');

    try {
      const res = await adminApi.uploadCandidateImage(file);
      if (res.success && res.url) {
        setImageUrl(res.url);
        const sourceLabel = res.source === 'cloudinary' ? 'Cloudinary CDN' : 'Server Storage';
        setUploadMessage(`✓ Photo uploaded successfully via ${sourceLabel}!`);
      } else {
        setUploadError(res.detail || 'Failed to upload photo.');
      }
    } catch (err) {
      setUploadError(err.message || 'Error uploading candidate image.');
    } finally {
      setIsUploading(false);
    }
  };

  const campusStudents = students.filter(s => !selectedCampus || s.campus.toLowerCase() === selectedCampus.toLowerCase());
  const campusClubs = clubs.filter(c => !selectedCampus || c.campus.toLowerCase() === selectedCampus.toLowerCase());

  // Set of students already registered as candidates across clubs
  const existingCandidateStudentIds = new Set(
    clubs.flatMap(c => (c.candidates || []).map(cand => String(cand.student_id).toLowerCase().trim()))
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!studentId || !clubId) return;
    onAddCandidate(studentId, clubId, position, imageUrl, manifesto);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="➕ Register Student as Candidate">
      <form onSubmit={handleSubmit}>
        {/* 1. CAMPUS SELECTOR */}
        <div className="form-group">
          <label className="form-label">📍 1. Select Campus *</label>
          <select 
            className="form-control"
            value={selectedCampus}
            onChange={(e) => handleCampusChange(e.target.value)}
            required
          >
            {campuses.length > 0 ? (
              campuses.map(c => (
                <option key={c.id} value={c.name}>
                  {c.name} ({c.code})
                </option>
              ))
            ) : (
              <option value={selectedCampus || 'Bengaluru Campus'}>{selectedCampus || 'Default Campus'}</option>
            )}
          </select>
        </div>

        {/* 2. STUDENT SELECTOR */}
        <div className="form-group">
          <label className="form-label">
            👤 2. Select Registered Student from {selectedCampus || 'Campus'} *
          </label>
          <select 
            className="form-control" 
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
          >
            <option value="">-- Choose Student ({campusStudents.length} available) --</option>
            {campusStudents.map(s => {
              const isAlreadyCandidate = existingCandidateStudentIds.has(String(s.enrollment_id).toLowerCase().trim());
              return (
                <option key={s.enrollment_id} value={s.enrollment_id} disabled={isAlreadyCandidate}>
                  {s.name} ({s.enrollment_id} - {s.department || 'General'}) {isAlreadyCandidate ? '⚠️ (Already a Candidate)' : ''}
                </option>
              );
            })}
          </select>
          {campusStudents.length === 0 && (
            <small style={{ color: 'var(--danger)', fontSize: '0.8rem', display: 'block', marginTop: '4px' }}>
              ⚠️ No students found for {selectedCampus}. Please add students to this campus in the Students tab first.
            </small>
          )}
        </div>

        {/* 3. ELECTION CLUB SELECTOR */}
        <div className="form-group">
          <label className="form-label">
            🗳️ 3. Election Club ({selectedCampus}) *
          </label>
          <select 
            className="form-control" 
            value={clubId}
            onChange={(e) => setClubId(e.target.value)}
            required
          >
            <option value="">-- Choose Election Club ({campusClubs.length} available) --</option>
            {campusClubs.map(c => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.campus})
              </option>
            ))}
          </select>
        </div>

        {/* 4. OFFICE / POSITION SELECTOR */}
        <div className="form-group">
          <label className="form-label">
            🏅 4. Running for Office / Position *
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <button
              type="button"
              className={`btn ${position === 'President' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 14px',
                fontWeight: 700,
                borderColor: position === 'President' ? 'var(--primary)' : 'var(--border-medium)',
                background: position === 'President' ? 'var(--primary)' : '#ffffff',
                color: position === 'President' ? '#ffffff' : 'var(--text-main)'
              }}
              onClick={() => setPosition('President')}
            >
              👑 President
            </button>
            <button
              type="button"
              className={`btn ${position === 'Vice President' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 14px',
                fontWeight: 700,
                borderColor: position === 'Vice President' ? 'var(--primary)' : 'var(--border-medium)',
                background: position === 'Vice President' ? 'var(--primary)' : '#ffffff',
                color: position === 'Vice President' ? '#ffffff' : 'var(--text-main)'
              }}
              onClick={() => setPosition('Vice President')}
            >
              🎖️ Vice President
            </button>
          </div>
        </div>

        {/* 5. CANDIDATE PHOTO / AVATAR (CLOUDINARY) */}
        <div className="form-group" style={{ background: 'var(--bg-surface-subtle)', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-medium)' }}>
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>📸 5. Candidate Photo (Cloudinary / Upload)</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Optional (Recommended)</span>
          </label>

          <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', marginTop: '8px' }}>
            {/* Preview Box */}
            <div style={{
              width: '74px',
              height: '74px',
              borderRadius: '50%',
              background: '#f1f5f9',
              border: '2px solid var(--border-medium)',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              {imageUrl ? (
                <img 
                  src={imageUrl} 
                  alt="Candidate preview" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <ImageIcon size={28} style={{ color: '#94a3b8' }} />
              )}
            </div>

            {/* Upload & URL Controls */}
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: '0.82rem', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  <Upload size={14} />
                  {isUploading ? 'Uploading to Cloudinary...' : 'Upload Photo'}
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '4px 8px', color: 'var(--danger)' }}
                    onClick={() => { setImageUrl(''); setUploadMessage(''); setUploadError(''); }}
                  >
                    Clear Photo
                  </button>
                )}
              </div>

              <input
                type="url"
                className="form-control"
                style={{ fontSize: '0.82rem', padding: '6px 10px' }}
                placeholder="Or paste direct image URL (Cloudinary, Unsplash, etc.)"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />

              {uploadMessage && (
                <div style={{ fontSize: '0.75rem', color: '#059669', marginTop: '4px', fontWeight: 600 }}>
                  {uploadMessage}
                </div>
              )}
              {uploadError && (
                <div style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '4px' }}>
                  {uploadError}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 6. CAMPAIGN MANIFESTO / VISION */}
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>📜 6. Campaign Manifesto & Vision</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Voters can read this before voting</span>
          </label>
          <textarea
            className="form-control"
            rows={3}
            placeholder="Share key initiatives, goals, and reasons why students should cast their vote for this candidate..."
            value={manifesto}
            onChange={(e) => setManifesto(e.target.value)}
            style={{ fontSize: '0.85rem', lineHeight: '1.45', resize: 'vertical' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-emerald" disabled={campusStudents.length === 0 || !studentId || !clubId || isUploading}>
            {isUploading ? 'Uploading Image...' : `Register ${position} Candidate`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
