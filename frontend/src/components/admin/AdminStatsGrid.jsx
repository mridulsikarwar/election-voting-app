import React from 'react';

export default function AdminStatsGrid({
  totalVotes = 0,
  totalPresidentVotes = 0,
  totalVicePresidentVotes = 0,
  totalCampuses = 0,
  totalClubs = 0,
  totalStudents = 0
}) {
  return (
    <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
      <div className="stat-card" style={{ borderTop: '3px solid var(--primary)' }}>
        <div className="stat-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          👑 President Votes
        </div>
        <div className="stat-value" style={{ color: 'var(--primary)' }}>{totalPresidentVotes}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Presidential ballots cast
        </div>
      </div>

      <div className="stat-card" style={{ borderTop: '3px solid #0d9488' }}>
        <div className="stat-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          🎖️ Vice President Votes
        </div>
        <div className="stat-value" style={{ color: '#0d9488' }}>{totalVicePresidentVotes}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Vice Presidential ballots cast
        </div>
      </div>

      <div className="stat-card" style={{ borderTop: '3px solid #6366f1' }}>
        <div className="stat-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          🗳️ Total Ballots Cast
        </div>
        <div className="stat-value" style={{ color: '#6366f1' }}>{totalVotes}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Combined participation
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-title">🏛️ Campuses</div>
        <div className="stat-value" style={{ color: 'var(--text-main)' }}>{totalCampuses}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Active voting hubs
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-title">🏢 Club Elections</div>
        <div className="stat-value" style={{ color: 'var(--success)' }}>{totalClubs}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Configured clubs
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-title">👥 Registered Students</div>
        <div className="stat-value" style={{ color: 'var(--warning)' }}>{totalStudents}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Eligible student roster
        </div>
      </div>
    </div>
  );
}
