import React from 'react';
import { Filter } from 'lucide-react';

export default function AdminNavigation({
  adminTab,
  setAdminTab,
  selectedCampusFilter,
  setSelectedCampusFilter,
  campuses = [],
  totalCampuses = 0,
  totalLogs = 0,
  onToggleCampusVoting
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', background: 'var(--bg-surface)', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <button 
          className={`btn ${adminTab === 'overview' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
          onClick={() => setAdminTab('overview')}
        >
          📊 Live Overview
        </button>
        <button 
          className={`btn ${adminTab === 'campuses' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
          onClick={() => setAdminTab('campuses')}
        >
          🏛️ Campuses ({totalCampuses})
        </button>
        <button 
          className={`btn ${adminTab === 'clubs' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
          onClick={() => setAdminTab('clubs')}
        >
          🗳️ Clubs & Candidates
        </button>
        <button 
          className={`btn ${adminTab === 'students' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
          onClick={() => setAdminTab('students')}
        >
          👥 Students Registry
        </button>
        <button 
          className={`btn ${adminTab === 'audit' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
          onClick={() => setAdminTab('audit')}
        >
          🪪 Audit Logs ({totalLogs})
        </button>
      </div>

      {/* Global Campus Filter dropdown & Quick Voting Toggle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Filter size={16} color="var(--text-muted)" />
          <select 
            className="form-control"
            value={selectedCampusFilter}
            onChange={(e) => setSelectedCampusFilter(e.target.value)}
            style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
          >
            <option value="">🌐 All Campuses</option>
            {campuses.map(c => (
              <option key={c.id} value={c.name}>{c.name} ({c.code})</option>
            ))}
          </select>
        </div>

        {(() => {
          if (!selectedCampusFilter) return null;
          const currentCampus = campuses.find(c => c.name.toLowerCase() === selectedCampusFilter.toLowerCase());
          if (!currentCampus) return null;
          const isVotingActive = currentCampus.is_voting_active !== 0;

          return (
            <button
              type="button"
              className="btn"
              onClick={() => {
                const action = isVotingActive ? 'STOP' : 'START';
                if (window.confirm(`Are you sure you want to ${action} voting for ${currentCampus.name}?`)) {
                  if (onToggleCampusVoting) onToggleCampusVoting(currentCampus.id, !isVotingActive);
                }
              }}
              style={{
                fontSize: '0.8rem',
                padding: '4px 10px',
                fontWeight: 700,
                borderRadius: 'var(--radius-sm)',
                background: isVotingActive ? '#fef2f2' : '#ecfdf5',
                color: isVotingActive ? '#dc2626' : '#059669',
                border: isVotingActive ? '1px solid #fca5a5' : '1px solid #6ee7b7',
                cursor: 'pointer'
              }}
              title={isVotingActive ? "Click to Stop Voting for this campus" : "Click to Start Voting for this campus"}
            >
              {isVotingActive ? '🔴 Stop Voting for ' + currentCampus.code : '🟢 Start Voting for ' + currentCampus.code}
            </button>
          );
        })()}
      </div>
    </div>
  );
}
