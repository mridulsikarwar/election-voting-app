import React from 'react';
import { CheckCircle2, Check, AlertTriangle, ShieldCheck } from 'lucide-react';
import CandidateCard from './CandidateCard';

export default function ClubBallotCard({
  club,
  index,
  selectedPresidentId = null,
  selectedVicePresidentId = null,
  onSelectCandidate,
  onViewDetails,
  isVotingActive = true
}) {
  const allCandidates = club.candidates || [];
  const presCandidates = club.president_candidates || allCandidates.filter(c => (c.position || 'President') === 'President');
  const vpCandidates = club.vice_president_candidates || allCandidates.filter(c => c.position === 'Vice President');

  const hasVotedPres = Boolean(club.has_voted_president);
  const hasVotedVP = Boolean(club.has_voted_vice_president);
  const isFullyVoted = Boolean(club.has_voted) || (hasVotedPres && hasVotedVP);

  const hasPresSelection = Boolean(selectedPresidentId);
  const hasVPSelection = Boolean(selectedVicePresidentId);

  // Determine overall status badge
  let statusBadge = null;
  if (isFullyVoted) {
    statusBadge = (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', color: 'var(--text-muted)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
        <CheckCircle2 size={16} /> All Ballots Cast
      </span>
    );
  } else if (!isVotingActive) {
    statusBadge = (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
        <AlertTriangle size={16} /> Voting Paused / Stopped
      </span>
    );
  } else {
    const selectedCount = (hasPresSelection ? 1 : 0) + (hasVPSelection ? 1 : 0);
    const availableOffices = (presCandidates.length > 0 && !hasVotedPres ? 1 : 0) + (vpCandidates.length > 0 && !hasVotedVP ? 1 : 0);

    if (selectedCount === availableOffices && availableOffices > 0) {
      statusBadge = (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', color: 'var(--primary)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
          <Check size={16} /> Both Offices Selected
        </span>
      );
    } else if (selectedCount > 0) {
      statusBadge = (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
          <Check size={16} /> {selectedCount} of {availableOffices} Selected
        </span>
      );
    } else if (hasVotedPres || hasVotedVP) {
      statusBadge = (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
          <ShieldCheck size={16} /> Partial Ballot Cast
        </span>
      );
    } else {
      statusBadge = (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--warning-light)', border: '1px solid var(--warning-border)', color: 'var(--warning)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 600 }}>
          Selections Pending
        </span>
      );
    }
  }

  const isCardHighlighted = hasPresSelection || hasVPSelection;

  return (
    <div 
      className="clean-card"
      style={{ 
        margin: 0,
        borderLeft: isFullyVoted 
          ? '6px solid var(--border-medium)' 
          : !isVotingActive
            ? '6px solid #f87171'
            : isCardHighlighted 
              ? '6px solid var(--primary)' 
              : '6px solid var(--border-subtle)',
        background: isFullyVoted ? 'var(--bg-surface-subtle)' : '#ffffff'
      }}
    >
      {/* Club Title & Status Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 800, background: 'var(--primary-light)', color: 'var(--primary)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
              Club #{index + 1}
            </span>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 700 }}>{club.name}</h3>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>
            {club.description || 'Campus student club election.'}
          </p>
        </div>

        <div>
          {statusBadge}
        </div>
      </div>

      {!isVotingActive && (
        <div style={{ padding: '0.75rem 1rem', marginBottom: '1.25rem', background: '#fff5f5', border: '1px solid #fed7d7', borderRadius: 'var(--radius-sm)', color: '#c53030', fontSize: '0.88rem', fontWeight: 600 }}>
          ⚠️ Voting for this campus is currently closed/stopped by election officers. Candidate selection is disabled.
        </div>
      )}

      {/* TWO SEPARATE RACES */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
        
        {/* 1. PRESIDENTIAL ELECTION */}
        <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '1.1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ 
                fontSize: '0.95rem', 
                fontWeight: 800, 
                color: 'var(--primary)', 
                background: 'var(--primary-light)', 
                padding: '3px 10px', 
                borderRadius: 'var(--radius-sm)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                Presidential Race
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                ({presCandidates.length} candidate{presCandidates.length === 1 ? '' : 's'})
              </span>
            </div>

            <div>
              {hasVotedPres ? (
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', background: '#ffffff', border: '1px solid var(--border-medium)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                  🔒 President Ballot Cast
                </span>
              ) : hasPresSelection ? (
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary)', background: '#ffffff', border: '1px solid var(--primary)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                  ✓ President Picked
                </span>
              ) : (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', background: '#ffffff', border: '1px solid var(--border-subtle)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                  Choose 1 President
                </span>
              )}
            </div>
          </div>

          {hasVotedPres ? (
            <div style={{ padding: '0.85rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px dashed var(--border-medium)' }}>
              🔒 You have already cast your ballot for <strong>President</strong> in this club.
            </div>
          ) : presCandidates.length > 0 ? (
            <div className="candidate-grid" style={{ margin: 0 }}>
              {presCandidates.map(candidate => (
                <CandidateCard
                  key={candidate.id}
                  candidate={{ ...candidate, club_id: club.id, club_name: club.name }}
                  isSelected={selectedPresidentId === candidate.id}
                  onSelect={() => onSelectCandidate(club.id, 'President', candidate.id)}
                  onViewDetails={onViewDetails}
                  disabled={!isVotingActive}
                />
              ))}
            </div>
          ) : (
            <div style={{ padding: '0.75rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', fontStyle: 'italic' }}>
              No candidates running for President in this club.
            </div>
          )}
        </div>

        {/* 2. VICE PRESIDENTIAL ELECTION */}
        <div style={{ background: '#f0fdfa', border: '1px solid #ccfbf1', borderRadius: 'var(--radius-md)', padding: '1.1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ 
                fontSize: '0.95rem', 
                fontWeight: 800, 
                color: '#0f766e', 
                background: '#ccfbf1', 
                padding: '3px 10px', 
                borderRadius: 'var(--radius-sm)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                Vice Presidential Race
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                ({vpCandidates.length} candidate{vpCandidates.length === 1 ? '' : 's'})
              </span>
            </div>

            <div>
              {hasVotedVP ? (
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', background: '#ffffff', border: '1px solid var(--border-medium)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                  🔒 Vice President Ballot Cast
                </span>
              ) : hasVPSelection ? (
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0d9488', background: '#ffffff', border: '1px solid #0d9488', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                  ✓ Vice President Picked
                </span>
              ) : (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', background: '#ffffff', border: '1px solid var(--border-subtle)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
                  Choose 1 Vice President
                </span>
              )}
            </div>
          </div>

          {hasVotedVP ? (
            <div style={{ padding: '0.85rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px dashed #99f6e4' }}>
              🔒 You have already cast your ballot for <strong>Vice President</strong> in this club.
            </div>
          ) : vpCandidates.length > 0 ? (
            <div className="candidate-grid" style={{ margin: 0 }}>
              {vpCandidates.map(candidate => (
                <CandidateCard
                  key={candidate.id}
                  candidate={{ ...candidate, club_id: club.id, club_name: club.name }}
                  isSelected={selectedVicePresidentId === candidate.id}
                  onSelect={() => onSelectCandidate(club.id, 'Vice President', candidate.id)}
                  onViewDetails={onViewDetails}
                  disabled={!isVotingActive}
                />
              ))}
            </div>
          ) : (
            <div style={{ padding: '0.75rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', fontStyle: 'italic' }}>
              No candidates running for Vice President in this club.
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
