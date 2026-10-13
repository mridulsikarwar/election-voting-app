import React from 'react';
import { Award, Mail, Building, GraduationCap, FileText, Check, Vote, X } from 'lucide-react';
import Modal from '../common/Modal';

export default function CandidateDetailsModal({
  candidate,
  isOpen,
  onClose,
  isSelected = false,
  onSelectCandidate,
  isVotingActive = true
}) {
  if (!isOpen || !candidate) return null;

  const isVP = (candidate.position || '').toLowerCase().includes('vice');
  const officeTitle = isVP ? 'Vice President' : 'President';
  const officeIcon = isVP ? '🎖️' : '👑';
  const accentColor = isVP ? '#0d9488' : 'var(--primary)';
  const badgeBg = isVP ? '#ccfbf1' : 'var(--primary-light)';
  const badgeColor = isVP ? '#0f766e' : 'var(--primary)';

  // Fallback initial generator
  const initials = (candidate.name || 'Candidate')
    .split(' ')
    .map(p => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const handleSelectAndClose = () => {
    if (onSelectCandidate && isVotingActive) {
      onSelectCandidate(candidate);
      onClose();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="560px">
      <div style={{ position: 'relative' }}>
        {/* Header Ribbon / Banner */}
        <div style={{
          background: `linear-gradient(135deg, ${accentColor}15, ${accentColor}30)`,
          borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
          padding: '1.25rem 1.25rem 1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          borderBottom: `2px solid ${accentColor}33`
        }}>
          {/* Candidate Image / Headshot */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            {candidate.image_url ? (
              <img
                src={candidate.image_url}
                alt={candidate.name}
                style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: `3px solid #ffffff`,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.12)'
                }}
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <div
              style={{
                width: '84px',
                height: '84px',
                borderRadius: '50%',
                background: `linear-gradient(135deg, ${accentColor}, #4f46e5)`,
                color: '#ffffff',
                display: candidate.image_url ? 'none' : 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.6rem',
                border: `3px solid #ffffff`,
                boxShadow: '0 4px 12px rgba(0,0,0,0.12)'
              }}
            >
              {initials}
            </div>
            
            <div style={{
              position: 'absolute',
              bottom: '-2px',
              right: '-2px',
              fontSize: '1.1rem',
              background: '#ffffff',
              borderRadius: '50%',
              width: '26px',
              height: '26px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.15)'
            }}>
              {officeIcon}
            </div>
          </div>

          {/* Name & Title */}
          <div style={{ flexGrow: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
              <span style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: 'var(--radius-full)',
                background: badgeBg,
                color: badgeColor,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                {officeIcon} Running for {officeTitle}
              </span>
              {isSelected && (
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: '#ecfdf5',
                  color: '#059669',
                  border: '1px solid #6ee7b7'
                }}>
                  ✓ Selected on your Ballot
                </span>
              )}
            </div>
            
            <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '2px 0 4px', color: 'var(--text-main)' }}>
              {candidate.name}
            </h3>
            
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Building size={14} color="var(--text-muted)" />
              <strong>{candidate.club_name || 'Election Club'}</strong>
            </div>
          </div>
        </div>

        {/* Candidate Profile Details Grid */}
        <div style={{ padding: '1.25rem' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '10px',
            marginBottom: '1.25rem'
          }}>
            <div style={{
              background: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 12px'
            }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase', fontWeight: 700 }}>
                <GraduationCap size={13} /> Department
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginTop: '2px' }}>
                {candidate.department || 'General Department'}
              </div>
            </div>

            <div style={{
              background: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 12px'
            }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase', fontWeight: 700 }}>
                <Award size={13} /> Enrollment ID
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginTop: '2px' }}>
                <code>{candidate.student_id}</code>
              </div>
            </div>

            {candidate.email && (
              <div style={{
                background: 'var(--bg-surface-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 12px',
                gridColumn: '1 / -1'
              }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase', fontWeight: 700 }}>
                  <Mail size={13} /> Student Email
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.85rem', marginTop: '2px' }}>
                  {candidate.email}
                </div>
              </div>
            )}
          </div>

          {/* Candidate Campaign Manifesto / Vision */}
          <div style={{
            background: '#ffffff',
            border: '1px solid var(--border-medium)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
            marginBottom: '1.25rem',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.86rem',
              fontWeight: 800,
              color: accentColor,
              marginBottom: '8px'
            }}>
              <FileText size={16} /> Campaign Vision & Manifesto
            </div>

            <p style={{
              fontSize: '0.9rem',
              lineHeight: 1.6,
              color: 'var(--text-main)',
              margin: 0,
              fontStyle: candidate.manifesto ? 'normal' : 'italic'
            }}>
              {candidate.manifesto || 
                `Dedicated to representing students, strengthening club engagement, and driving transparent, inclusive decision-making across all campus initiatives.`
              }
            </p>
          </div>

          {/* Modal Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
            >
              Close
            </button>

            {isVotingActive && (
              <button
                type="button"
                className={`btn ${isSelected ? 'btn-secondary' : 'btn-primary'}`}
                style={{
                  background: isSelected ? '#ecfdf5' : accentColor,
                  color: isSelected ? '#047857' : '#ffffff',
                  borderColor: isSelected ? '#6ee7b7' : accentColor,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
                onClick={handleSelectAndClose}
              >
                {isSelected ? (
                  <>
                    <Check size={16} /> Selected on Ballot
                  </>
                ) : (
                  <>
                    <Vote size={16} /> Pick this Candidate
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
