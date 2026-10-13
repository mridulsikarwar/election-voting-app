import React, { useState, useEffect, useRef } from 'react';
import Modal from '../../common/Modal';
import { adminApi } from '../../../api/adminApi';
import { Upload, Image as ImageIcon, CheckCircle2, UserCheck } from 'lucide-react';

export default function EditCandidateModal({
  isOpen,
  onClose,
  candidate,
  onUpdateCandidate
}) {
  const [position, setPosition] = useState('President');
  const [imageUrl, setImageUrl] = useState('');
  const [manifesto, setManifesto] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen && candidate) {
      setPosition(candidate.position || 'President');
      setImageUrl(candidate.image_url || '');
      setManifesto(candidate.manifesto || '');
      setUploadMessage('');
      setUploadError('');
    }
  }, [isOpen, candidate]);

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

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!candidate) return;
    onUpdateCandidate(candidate.id, {
      position,
      image_url: imageUrl,
      manifesto
    });
  };

  if (!candidate) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`✏️ Edit Candidate: ${candidate.name}`}>
      <form onSubmit={handleSubmit}>
        {/* READONLY CANDIDATE INFO */}
        <div style={{
          background: 'var(--bg-surface-subtle)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 14px',
          marginBottom: '1rem',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{candidate.name}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              ID: {candidate.student_id} • {candidate.department || 'General'}
            </div>
          </div>
          <span className="badge badge-primary" style={{ fontSize: '0.78rem' }}>
            {candidate.club_name || candidate.club_id || 'Election Candidate'}
          </span>
        </div>

        {/* 1. POSITION SELECTOR */}
        <div className="form-group">
          <label className="form-label">🏅 Running for Office / Position *</label>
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

        {/* 2. PHOTO UPLOAD / CLOUDINARY */}
        <div className="form-group" style={{ background: 'var(--bg-surface-subtle)', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-medium)' }}>
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>📸 Candidate Photo (Cloudinary / Upload)</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Shown to voters on ballots</span>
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
                  alt={candidate.name}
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
                  {isUploading ? 'Uploading to Cloudinary...' : 'Upload New Photo'}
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

        {/* 3. MANIFESTO / VISION */}
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>📜 Campaign Manifesto & Vision</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Voters can view this before voting</span>
          </label>
          <textarea
            className="form-control"
            rows={4}
            placeholder="Share key initiatives, goals, and reasons why students should vote for this candidate..."
            value={manifesto}
            onChange={(e) => setManifesto(e.target.value)}
            style={{ fontSize: '0.85rem', lineHeight: '1.45', resize: 'vertical' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isUploading}>
            {isUploading ? 'Uploading...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
