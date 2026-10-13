import React from 'react';
import { Vote, AlertTriangle } from 'lucide-react';

export default function FloatingVoteBar({
  studentProfile,
  selectedCount,
  totalVotableClubs,
  loading,
  isVotingActive = true,
  onClear,
  onReview
}) {
  if (!totalVotableClubs || totalVotableClubs === 0) return null;

  return (
    <div style={{
      position: 'sticky',
      bottom: 0,
      background: '#ffffff',
      borderTop: isVotingActive ? '1px solid var(--border-medium)' : '2px solid #f87171',
      padding: '1rem 1.5rem',
      boxShadow: '0 -4px 16px rgba(0,0,0,0.08)',
      zIndex: 40,
      marginTop: '2rem'
    }}>
      <div className="container" style={{ padding: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isVotingActive ? (
              <>
                <Vote size={20} color="var(--primary)" />
                <span>Ballot Status: <strong>{selectedCount} of {totalVotableClubs}</strong> office ballots selected</span>
              </>
            ) : (
              <>
                <AlertTriangle size={20} color="#dc2626" />
                <span style={{ color: '#dc2626' }}>Voting is currently STOPPED for {studentProfile.campus}</span>
              </>
            )}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Campus: <strong>{studentProfile.campus}</strong> {isVotingActive ? '• All votes will be recorded together atomically.' : '• Submissions are disabled by administrator.'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            type="button" 
            className="btn btn-secondary"
            onClick={onClear}
            disabled={selectedCount === 0 || loading || !isVotingActive}
            style={{ fontSize: '0.9rem' }}
          >
            Clear Choices
          </button>
          <button 
            type="button" 
            className="btn btn-emerald"
            disabled={selectedCount === 0 || loading || !isVotingActive}
            onClick={onReview}
            style={{ 
              fontSize: '1rem', 
              padding: '0.75rem 1.8rem',
              background: !isVotingActive ? '#9ca3af' : undefined,
              cursor: !isVotingActive ? 'not-allowed' : 'pointer'
            }}
          >
            {isVotingActive ? (
              <>
                <Vote size={18} /> Review & Cast All Votes ({selectedCount}) ➔
              </>
            ) : (
              'Voting Closed for Campus'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
