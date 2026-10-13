import React from 'react';
import { PlusCircle, Trash2, Edit2, Power, PowerOff, CheckCircle2, AlertCircle, FileText } from 'lucide-react';

export default function ClubsTab({
  clubs = [],
  onOpenAddClubModal,
  onOpenAddCandidateModal,
  onEditCandidate,
  onToggleClubStatus,
  onDeleteClub,
  onDeleteCandidate
}) {
  return (
    <div className="clean-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h3 style={{ fontSize: '1.3rem' }}>🗳️ Election Clubs & Candidates</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Manage election clubs, toggle their active/connected status for campuses, or remove them.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={onOpenAddClubModal}>
            <PlusCircle size={16} /> Add Election Club
          </button>
          <button className="btn btn-emerald" onClick={() => onOpenAddCandidateModal()}>
            <PlusCircle size={16} /> Assign Candidate
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {clubs.length > 0 ? (
          clubs.map(club => {
            const isConnected = club.is_active === 1 || club.is_active === true || club.is_active === undefined;
            const allCands = club.candidates || [];
            const isVp = c => (c.position || '').toLowerCase().includes('vice');
            const presCands = allCands.filter(c => !isVp(c));
            const vpCands = allCands.filter(c => isVp(c));
            const presVotes = club.president_votes !== undefined ? club.president_votes : presCands.reduce((s, c) => s + (c.votes || 0), 0);
            const vpVotes = club.vice_president_votes !== undefined ? club.vice_president_votes : vpCands.reduce((s, c) => s + (c.votes || 0), 0);

            return (
              <div 
                key={club.id} 
                style={{ 
                  background: isConnected ? 'var(--bg-surface-subtle)' : '#fbfbfc', 
                  borderRadius: 'var(--radius-md)', 
                  padding: '1.25rem', 
                  border: isConnected ? '1px solid var(--border-subtle)' : '1px dashed var(--border-medium)',
                  opacity: isConnected ? 1 : 0.82
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h4 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>{club.name}</h4>
                      
                      {/* Connection / Status Badge */}
                      {isConnected ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--success-light)', color: 'var(--success)', border: '1px solid var(--success-border)', padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: '0.75rem', fontWeight: 700 }}>
                          <CheckCircle2 size={13} /> Connected & Active
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--bg-surface)', color: 'var(--text-muted)', border: '1px solid var(--border-medium)', padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: '0.75rem', fontWeight: 600 }}>
                          <AlertCircle size={13} /> Disconnected / Disabled
                        </span>
                      )}
                    </div>
                    
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      📍 Campus: <strong>{club.campus}</strong> • {club.description || 'General Club Election'}
                    </div>
                  </div>

                  {/* Actions Header Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {/* Toggle Active/Connected Button */}
                    <button 
                      className={`btn ${isConnected ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ fontSize: '0.78rem', padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
                      onClick={() => onToggleClubStatus(club.id, !isConnected, club.name)}
                      title={isConnected ? 'Disable/Disconnect this club from election' : 'Enable/Connect this club to election'}
                    >
                      {isConnected ? <PowerOff size={13} color="var(--danger)" /> : <Power size={13} />}
                      {isConnected ? 'Disconnect' : 'Connect / Enable'}
                    </button>

                    {/* Add Candidate Button */}
                    <button 
                      className="btn btn-secondary"
                      style={{ fontSize: '0.78rem', padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => onOpenAddCandidateModal(club.campus, club.id)}
                    >
                      <PlusCircle size={14} /> Add Candidate
                    </button>

                    {/* Delete Club Button */}
                    <button 
                      className="btn btn-secondary"
                      style={{ fontSize: '0.78rem', padding: '4px 8px', color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                      onClick={() => onDeleteClub(club.id, club.name)}
                      title="Delete this club"
                    >
                      <Trash2 size={14} />
                    </button>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--primary)', background: 'var(--primary-light)', padding: '3px 9px', borderRadius: 'var(--radius-full)', border: '1px solid var(--primary-border)' }}>
                        👑 {presVotes} Pres Votes
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f766e', background: '#ccfbf1', padding: '3px 9px', borderRadius: 'var(--radius-full)', border: '1px solid #99f6e4' }}>
                        🎖️ {vpVotes} VP Votes
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', background: '#ffffff', padding: '3px 9px', borderRadius: 'var(--radius-full)', border: '1px solid var(--border-subtle)' }}>
                        🗳️ {club.votes_cast || 0} Total Ballots
                      </span>
                    </div>
                  </div>
                </div>

                {/* Candidate Rosters grouped by Position */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px', marginTop: '14px' }}>
                  {/* President Section */}
                  <div style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', paddingBottom: '6px', borderBottom: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        👑 President Candidates ({presCands.length})
                      </span>
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                        onClick={() => onOpenAddCandidateModal(club.campus, club.id, 'President')}
                      >
                        <PlusCircle size={13} /> Add
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {presCands.length > 0 ? (
                        presCands.map(cand => (
                          <div key={cand.id} style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontWeight: 800, fontSize: '0.82rem', flexShrink: 0, border: '1px solid var(--border-medium)' }}>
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
                                <div style={{ fontWeight: 700, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  {cand.name}
                                  {cand.manifesto && (
                                    <span title="Campaign Manifesto set" style={{ fontSize: '0.65rem', background: '#e0e7ff', color: '#4338ca', padding: '1px 5px', borderRadius: '4px', fontWeight: 600 }}>
                                      Manifesto
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                  {cand.student_id} • 👑 <strong style={{ color: 'var(--primary)' }}>{cand.votes || 0} Pres votes</strong>
                                </div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', padding: '4px' }}
                                onClick={() => onEditCandidate && onEditCandidate({ ...cand, club_name: club.name })}
                                title="Edit Candidate Photo & Manifesto"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '4px' }}
                                onClick={() => onDeleteCandidate(cand.id, cand.name)}
                                title="Remove candidate"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                          No President candidates yet.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Vice President Section */}
                  <div style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', paddingBottom: '6px', borderBottom: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.85rem', color: '#0d9488', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        🎖️ Vice President Candidates ({vpCands.length})
                      </span>
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', color: '#0d9488', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                        onClick={() => onOpenAddCandidateModal(club.campus, club.id, 'Vice President')}
                      >
                        <PlusCircle size={13} /> Add
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {vpCands.length > 0 ? (
                        vpCands.map(cand => (
                          <div key={cand.id} style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#ccfbf1', color: '#0f766e', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontWeight: 800, fontSize: '0.82rem', flexShrink: 0, border: '1px solid var(--border-medium)' }}>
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
                                <div style={{ fontWeight: 700, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  {cand.name}
                                  {cand.manifesto && (
                                    <span title="Campaign Manifesto set" style={{ fontSize: '0.65rem', background: '#e0e7ff', color: '#4338ca', padding: '1px 5px', borderRadius: '4px', fontWeight: 600 }}>
                                      Manifesto
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                  {cand.student_id} • 🎖️ <strong style={{ color: '#0d9488' }}>{cand.votes || 0} VP votes</strong>
                                </div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                style={{ background: 'none', border: 'none', color: '#0d9488', cursor: 'pointer', padding: '4px' }}
                                onClick={() => onEditCandidate && onEditCandidate({ ...cand, club_name: club.name })}
                                title="Edit Candidate Photo & Manifesto"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '4px' }}
                                onClick={() => onDeleteCandidate(cand.id, cand.name)}
                                title="Remove candidate"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                          No Vice President candidates yet.
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
            No election clubs found. Click "+ Add Election Club" above to create one.
          </div>
        )}
      </div>
    </div>
  );
}
