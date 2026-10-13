import React from 'react';
import { Info, Check } from 'lucide-react';

export default function CandidateCard({ 
  candidate, 
  isSelected, 
  onSelect, 
  onViewDetails, 
  disabled = false 
}) {
  const isVP = (candidate.position || '').toLowerCase().includes('vice');
  const accentColor = isVP ? '#0d9488' : 'var(--primary)';
  const badgeBg = isVP ? '#ccfbf1' : 'var(--primary-light)';
  const badgeColor = isVP ? '#0f766e' : 'var(--primary)';

  const initials = (candidate.name || 'Candidate')
    .split(' ')
    .map(p => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const handleDetailsClick = (e) => {
    e.stopPropagation();
    if (onViewDetails) {
      onViewDetails(candidate);
    }
  };

  return (
    <div 
      className={`candidate-card ${isSelected ? 'selected' : ''}`}
      onClick={disabled ? undefined : onSelect}
      style={{ 
        minHeight: '160px', 
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.65 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
        borderColor: isSelected ? accentColor : undefined,
        boxShadow: isSelected ? `0 0 0 2px ${accentColor}33` : undefined,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
      }}
    >
      <div>
        {/* Top Badges & Selection Indicator */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ 
            fontSize: '0.72rem', 
            fontWeight: 800, 
            padding: '2px 8px', 
            borderRadius: 'var(--radius-full)', 
            background: badgeBg, 
            color: badgeColor,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px'
          }}>
            {isVP ? '🎖️ Vice President' : '👑 President'}
          </span>
          <div style={{ 
            width: '22px', 
            height: '22px', 
            borderRadius: '50%', 
            border: isSelected ? `6px solid ${accentColor}` : '2px solid var(--border-medium)',
            background: isSelected ? accentColor : '#ffffff',
            transition: 'var(--transition)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }} />
        </div>

        {/* Candidate Profile: Avatar + Name & Dept */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
          {/* Candidate Photo */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            {candidate.image_url ? (
              <img 
                src={candidate.image_url} 
                alt={candidate.name}
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: `2px solid ${isSelected ? accentColor : 'var(--border-subtle)'}`,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
                }}
                onError={(e) => {
                  e.target.style.display = 'none';
                  if (e.target.nextSibling) {
                    e.target.nextSibling.style.display = 'flex';
                  }
                }}
              />
            ) : null}
            <div 
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '50%',
                background: `linear-gradient(135deg, ${accentColor}, #4f46e5)`,
                color: '#ffffff',
                display: candidate.image_url ? 'none' : 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '1.05rem',
                border: `2px solid ${isSelected ? accentColor : 'var(--border-subtle)'}`,
                boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
              }}
            >
              {initials}
            </div>
          </div>

          <div style={{ flexGrow: 1, minWidth: 0 }}>
            <h4 style={{ 
              fontSize: '1.05rem', 
              fontWeight: 700, 
              margin: '0 0 2px', 
              color: isSelected ? accentColor : 'var(--text-main)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {candidate.name}
            </h4>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              🏛️ {candidate.department || 'General'}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              ID: {candidate.student_id}
            </div>
          </div>
        </div>

        {/* Manifesto preview snippet if available */}
        {candidate.manifesto && (
          <div style={{
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
            background: 'var(--bg-surface-subtle)',
            borderRadius: 'var(--radius-sm)',
            padding: '6px 8px',
            marginBottom: '6px',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            lineHeight: 1.35
          }}>
            "{candidate.manifesto}"
          </div>
        )}
      </div>

      {/* Footer: View Details button & Pick Status */}
      <div style={{ 
        marginTop: '0.5rem', 
        paddingTop: '0.5rem', 
        borderTop: '1px solid var(--border-subtle)', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        gap: '8px'
      }}>
        <button
          type="button"
          onClick={handleDetailsClick}
          style={{
            background: 'none',
            border: 'none',
            padding: '2px 0',
            fontSize: '0.76rem',
            fontWeight: 700,
            color: accentColor,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px'
          }}
          title="View candidate background and full manifesto"
        >
          <Info size={13} /> View Manifesto
        </button>

        <span style={{ 
          fontSize: '0.78rem', 
          fontWeight: 700, 
          color: isSelected ? accentColor : 'var(--text-muted)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px'
        }}>
          {isSelected ? '✓ Picked' : disabled ? 'Closed' : 'Click to Pick'}
        </span>
      </div>
    </div>
  );
}
