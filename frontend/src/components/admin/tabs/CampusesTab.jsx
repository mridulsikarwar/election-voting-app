import React, { useState } from 'react';
import { PlusCircle, Edit2, Trash2, Play, Square, AlertCircle, CheckCircle } from 'lucide-react';

export default function CampusesTab({
  campuses = [],
  onOpenAddModal,
  onOpenEditModal,
  onDeleteCampus,
  onToggleCampusVoting
}) {
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const handleToggleVoting = async (campus) => {
    const isCurrentlyActive = campus.is_voting_active !== 0;
    const actionName = isCurrentlyActive ? 'STOP' : 'START';
    const confirmMsg = isCurrentlyActive
      ? `Are you sure you want to STOP voting for "${campus.name}"? Students registered in this campus will NOT be able to cast ballots until voting is started again.`
      : `Are you sure you want to START voting for "${campus.name}"? Registered students in this campus will be able to cast ballots.`;

    if (!window.confirm(confirmMsg)) return;

    setActionLoadingId(campus.id);
    try {
      if (onToggleCampusVoting) {
        await onToggleCampusVoting(campus.id, !isCurrentlyActive);
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="clean-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h3 style={{ fontSize: '1.3rem' }}>🏛️ University Campuses & Voting Control</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Manage campus branches and control live voting status (Start/Stop Voting) independently for each campus.
          </p>
        </div>

        <button className="btn btn-primary" onClick={onOpenAddModal}>
          <PlusCircle size={18} /> Add New Campus
        </button>
      </div>

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>Campus Code</th>
              <th>Campus Name</th>
              <th>Location / Zone</th>
              <th>Voting Status</th>
              <th>Students</th>
              <th>Clubs</th>
              <th>Ballots & Race Tally</th>
              <th>Voting Control</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {campuses.map(campus => {
              const isVotingActive = campus.is_voting_active !== 0;
              const isLoading = actionLoadingId === campus.id;

              return (
                <tr key={campus.id}>
                  <td>
                    <span style={{ fontWeight: 800, color: 'var(--primary)', background: 'var(--primary-light)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                      {campus.code}
                    </span>
                  </td>
                  <td>
                    <strong>{campus.name}</strong>
                    {campus.description && (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {campus.description}
                      </div>
                    )}
                  </td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>📍 {campus.location || '—'}</td>
                  <td>
                    {isVotingActive ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: '#ecfdf5',
                        color: '#047857',
                        border: '1px solid #a7f3d0',
                        padding: '3px 10px',
                        borderRadius: 'var(--radius-full)',
                        fontSize: '0.78rem',
                        fontWeight: 700
                      }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                        Voting Active
                      </span>
                    ) : (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: '#fef2f2',
                        color: '#b91c1c',
                        border: '1px solid #fecaca',
                        padding: '3px 10px',
                        borderRadius: 'var(--radius-full)',
                        fontSize: '0.78rem',
                        fontWeight: 700
                      }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
                        Voting Stopped
                      </span>
                    )}
                  </td>
                  <td><strong>{campus.students_count || 0}</strong></td>
                  <td><strong>{campus.clubs_count || 0}</strong></td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--primary)' }}>
                        👑 {campus.president_votes !== undefined ? campus.president_votes : 0} Pres
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0d9488' }}>
                        🎖️ {campus.vice_president_votes !== undefined ? campus.vice_president_votes : 0} VP
                      </span>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                        🗳️ {campus.votes_count || 0} Total Ballots
                      </span>
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn"
                      disabled={isLoading}
                      onClick={() => handleToggleVoting(campus)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        borderRadius: 'var(--radius-sm)',
                        background: isVotingActive ? '#fef2f2' : '#ecfdf5',
                        color: isVotingActive ? '#dc2626' : '#059669',
                        border: isVotingActive ? '1px solid #fca5a5' : '1px solid #6ee7b7',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                      title={isVotingActive ? "Click to stop voting for this campus" : "Click to start voting for this campus"}
                    >
                      {isVotingActive ? (
                        <>
                          <Square size={14} fill="#dc2626" /> Stop Voting
                        </>
                      ) : (
                        <>
                          <Play size={14} fill="#059669" /> Start Voting
                        </>
                      )}
                    </button>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button 
                        className="btn btn-secondary"
                        style={{ padding: '5px 8px', color: 'var(--primary)' }}
                        onClick={() => onOpenEditModal(campus)}
                        title="Edit Campus"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button 
                        className="btn btn-secondary"
                        style={{ padding: '5px 8px', color: 'var(--danger)' }}
                        onClick={() => onDeleteCampus(campus.id, campus.name)}
                        title="Delete Campus"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
