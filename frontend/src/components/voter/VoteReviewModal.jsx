import React from 'react';
import { Vote } from 'lucide-react';
import Modal from '../common/Modal';

export default function VoteReviewModal({
  isOpen,
  studentProfile,
  ballotClubs,
  selections,
  loading,
  errorMsg = '',
  onClose,
  onConfirm
}) {
  if (!isOpen || !studentProfile) return null;

  return (
    <Modal isOpen={isOpen} onClose={loading ? undefined : onClose} maxWidth="580px">
      <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
        <div style={{ width: '52px', height: '52px', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', borderRadius: '50%', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
          <Vote size={26} />
        </div>
        <h3 style={{ fontSize: '1.4rem' }}>Confirm Your Campus Ballot</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
          Please review your selections before committing them to the official database.
        </p>
      </div>

      <div style={{ background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem', border: '1px solid var(--border-subtle)', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ fontSize: '0.85rem', marginBottom: '8px', color: 'var(--text-secondary)', flexShrink: 0 }}>
          <strong>Voter:</strong> {studentProfile.name} ({studentProfile.email}) • <strong>{studentProfile.campus}</strong>
        </div>

        <div className="vote-review-list">
          {Object.entries(selections).map(([key, candId]) => {
            const [clubId, positionPart] = key.includes('__') ? key.split('__') : [key, 'President'];
            const club = ballotClubs.find(c => c.id === clubId);
            const cand = club?.candidates?.find(c => c.id === candId);
            const position = positionPart || cand?.position || 'President';
            const isVP = position === 'Vice President';

            return (
              <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '10px 14px', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{club?.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-full)',
                      background: isVP ? '#ccfbf1' : 'var(--primary-light)',
                      color: isVP ? '#0f766e' : 'var(--primary)'
                    }}>
                      {isVP ? 'Vice President' : 'President'}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Dept: {cand?.department || 'General'}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ color: isVP ? '#0d9488' : 'var(--primary)', fontWeight: 800, fontSize: '0.98rem' }}>
                      {cand?.name}
                    </span>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{cand?.student_id}</div>
                  </div>
                  {cand?.image_url ? (
                    <img
                      src={cand.image_url}
                      alt={cand.name}
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: `2px solid ${isVP ? '#0d9488' : 'var(--primary)'}`
                      }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ) : (
                    <div style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: isVP ? '#ccfbf1' : 'var(--primary-light)',
                      color: isVP ? '#0f766e' : 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '0.85rem',
                      border: `2px solid ${isVP ? '#99f6e4' : 'var(--primary-border)'}`
                    }}>
                      {(cand?.name || 'C')[0]}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          color: '#b91c1c',
          padding: '0.75rem 1rem',
          borderRadius: 'var(--radius-sm)',
          fontSize: '0.85rem',
          fontWeight: 600,
          marginBottom: '1rem'
        }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
        <button 
          type="button" 
          className="btn btn-secondary" 
          onClick={onClose}
          disabled={loading}
        >
          Back to Edit
        </button>
        <button 
          type="button" 
          className="btn btn-emerald"
          onClick={onConfirm}
          disabled={loading}
          style={{ padding: '0.75rem 1.6rem' }}
        >
          {loading ? 'Committing Votes...' : '✓ Confirm & Cast All Votes'}
        </button>
      </div>
    </Modal>
  );
}
