import React from 'react';
import { Trash2 } from 'lucide-react';

export default function OverviewTab({
  clubs = [],
  selectedClubId,
  setSelectedClubId,
  selectedClub,
  onDeleteCandidate
}) {
  return (
    <div className="clean-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h3 style={{ fontSize: '1.3rem' }}>📊 Live Leaderboard & Standings</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Real-time vote tallies and candidate rankings by election club.
          </p>
        </div>

        <div>
          <select 
            className="form-control" 
            value={selectedClubId} 
            onChange={(e) => setSelectedClubId(e.target.value)}
            style={{ minWidth: '240px' }}
          >
            {clubs.map(c => {
              const pVotes = c.president_votes !== undefined ? c.president_votes : (c.candidates ? c.candidates.filter(x => (x.position || 'President') === 'President').reduce((s, x) => s + (x.votes || 0), 0) : 0);
              const vVotes = c.vice_president_votes !== undefined ? c.vice_president_votes : (c.candidates ? c.candidates.filter(x => x.position === 'Vice President').reduce((s, x) => s + (x.votes || 0), 0) : 0);
              return (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.campus}) — 👑 {pVotes} Pres / 🎖️ {vVotes} VP
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {selectedClub ? (
        <div>
          {(() => {
            const allCands = selectedClub.candidates || [];
            const isVp = c => (c.position || '').toLowerCase().includes('vice');
            const presCands = allCands.filter(c => !isVp(c));
            const vpCands = allCands.filter(c => isVp(c));
            const presVotes = presCands.reduce((s, c) => s + (c.votes || 0), 0);
            const vpVotes = vpCands.reduce((s, c) => s + (c.votes || 0), 0);

            return (
              <>
                <div style={{ marginBottom: '1.25rem', padding: '0.75rem 1rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong>{selectedClub.name}</strong> • 📍 <span>{selectedClub.campus}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.88rem' }}>
                      👑 {presVotes} President Votes
                    </span>
                    <span>•</span>
                    <span style={{ fontWeight: 700, color: '#0d9488', fontSize: '0.88rem' }}>
                      🎖️ {vpVotes} Vice President Votes
                    </span>
                    <span>•</span>
                    <span style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                      🗳️ {selectedClub.votes_cast || 0} Total Ballots
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                  {/* PRESIDENTIAL RACE */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--primary)', background: 'var(--primary-light)', padding: '3px 10px', borderRadius: 'var(--radius-sm)' }}>
                        👑 Presidential Race Standings
                      </span>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        ({presCands.length} candidates • {presVotes} total votes)
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      {presCands.length > 0 ? (
                        presCands.map(cand => {
                          const denom = Math.max(1, presVotes);
                          const pct = ((cand.votes / denom) * 100).toFixed(1);

                          return (
                            <div 
                              key={cand.id}
                              style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem' }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontWeight: 800, fontSize: '0.8rem', flexShrink: 0, border: '1px solid var(--border-medium)' }}>
                                    {cand.image_url ? (
                                      <img 
                                        src={cand.image_url} 
                                        alt={cand.name} 
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                                        onError={(e) => { e.currentTarget.style.display = 'none'; }} 
                                      />
                                    ) : (
                                      cand.name?.slice(0, 2).toUpperCase()
                                    )}
                                  </div>
                                  <div>
                                    <strong style={{ fontSize: '1.05rem' }}>{cand.name}</strong>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: '8px' }}>
                                      ({cand.student_id} • {cand.department})
                                    </span>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                  <span style={{ fontWeight: 800, color: 'var(--primary)', fontSize: '1.05rem' }}>
                                    {cand.votes} Votes ({pct}%)
                                  </span>
                                  <button 
                                    className="btn btn-secondary" 
                                    style={{ padding: '4px 8px', color: 'var(--danger)' }}
                                    onClick={() => onDeleteCandidate(cand.id, cand.name)}
                                    title="Remove Candidate"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </div>

                              <div style={{ width: '100%', height: '10px', background: 'var(--bg-surface-subtle)', borderRadius: '99px', overflow: 'hidden' }}>
                                <div 
                                  style={{ 
                                    width: `${Math.max(2, pct)}%`, 
                                    height: '100%', 
                                    background: 'var(--primary)', 
                                    borderRadius: '99px',
                                    transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)'
                                  }} 
                                />
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', fontStyle: 'italic' }}>
                          No candidates running for President in this club.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* VICE PRESIDENTIAL RACE */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      <span style={{ fontSize: '1rem', fontWeight: 800, color: '#0d9488', background: '#ccfbf1', padding: '3px 10px', borderRadius: 'var(--radius-sm)' }}>
                        🎖️ Vice Presidential Race Standings
                      </span>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        ({vpCands.length} candidates • {vpVotes} total votes)
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      {vpCands.length > 0 ? (
                        vpCands.map(cand => {
                          const denom = Math.max(1, vpVotes);
                          const pct = ((cand.votes / denom) * 100).toFixed(1);

                          return (
                            <div 
                              key={cand.id}
                              style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem' }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#ccfbf1', color: '#0f766e', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontWeight: 800, fontSize: '0.8rem', flexShrink: 0, border: '1px solid var(--border-medium)' }}>
                                    {cand.image_url ? (
                                      <img 
                                        src={cand.image_url} 
                                        alt={cand.name} 
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                                        onError={(e) => { e.currentTarget.style.display = 'none'; }} 
                                      />
                                    ) : (
                                      cand.name?.slice(0, 2).toUpperCase()
                                    )}
                                  </div>
                                  <div>
                                    <strong style={{ fontSize: '1.05rem' }}>{cand.name}</strong>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: '8px' }}>
                                      ({cand.student_id} • {cand.department})
                                    </span>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                  <span style={{ fontWeight: 800, color: '#0d9488', fontSize: '1.05rem' }}>
                                    {cand.votes} Votes ({pct}%)
                                  </span>
                                  <button 
                                    className="btn btn-secondary" 
                                    style={{ padding: '4px 8px', color: 'var(--danger)' }}
                                    onClick={() => onDeleteCandidate(cand.id, cand.name)}
                                    title="Remove Candidate"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </div>

                              <div style={{ width: '100%', height: '10px', background: 'var(--bg-surface-subtle)', borderRadius: '99px', overflow: 'hidden' }}>
                                <div 
                                  style={{ 
                                    width: `${Math.max(2, pct)}%`, 
                                    height: '100%', 
                                    background: '#0d9488', 
                                    borderRadius: '99px',
                                    transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)'
                                  }} 
                                />
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', fontStyle: 'italic' }}>
                          No candidates running for Vice President in this club.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)' }}>No active election selected.</p>
      )}
    </div>
  );
}
