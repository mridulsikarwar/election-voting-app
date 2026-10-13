import React from 'react';

export default function CandidateCard({ candidate, isSelected, onSelect, disabled = false }) {
  const isVP = candidate.position === 'Vice President';
  const accentColor = isVP ? '#0d9488' : 'var(--primary)';
  const badgeBg = isVP ? '#ccfbf1' : 'var(--primary-light)';
  const badgeColor = isVP ? '#0f766e' : 'var(--primary)';

  return (
    <div 
      className={`candidate-card ${isSelected ? 'selected' : ''}`}
      onClick={disabled ? undefined : onSelect}
      style={{ 
        minHeight: '135px', 
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.65 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
        borderColor: isSelected ? accentColor : undefined,
        boxShadow: isSelected ? `0 0 0 2px ${accentColor}33` : undefined
      }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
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
            width: '20px', 
            height: '20px', 
            borderRadius: '50%', 
            border: isSelected ? `6px solid ${accentColor}` : '2px solid var(--border-medium)',
            background: '#ffffff',
            transition: 'var(--transition)'
          }} />
        </div>

        <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '2px', color: isSelected ? accentColor : 'var(--text-main)' }}>
          {candidate.name}
        </h4>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <span>🏛️ {candidate.department || 'General'}</span>
          <span>ID: {candidate.student_id}</span>
        </div>
      </div>

      <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {candidate.email}
        </span>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: isSelected ? accentColor : 'var(--text-muted)' }}>
          {isSelected ? '✓ Selected' : disabled ? 'Voting Stopped' : 'Click to Pick'}
        </span>
      </div>
    </div>
  );
}
