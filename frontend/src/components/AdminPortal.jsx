import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Users, 
  Vote, 
  Building2, 
  PlusCircle, 
  RefreshCw, 
  LogOut, 
  AlertCircle, 
  CheckCircle2, 
  Trash2,
  Lock
} from 'lucide-react';

export default function AdminPortal() {
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => {
    return Boolean(sessionStorage.getItem('adminToken'));
  });

  // Login form state
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('admin123');
  const [loginError, setLoginError] = useState('');

  // Dashboard Data State
  const [dashboardData, setDashboardData] = useState({
    total_votes: 0,
    total_students: 0,
    total_clubs: 0,
    clubs: [],
    students: [],
    voter_logs: []
  });

  const [selectedClubId, setSelectedClubId] = useState('');
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  // Modals
  const [showAddClubModal, setShowAddClubModal] = useState(false);
  const [showAddCandidateModal, setShowAddCandidateModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);

  // Form states for modals
  const [newClubName, setNewClubName] = useState('');
  const [newClubCampus, setNewClubCampus] = useState('Main Campus');
  const [newClubDesc, setNewClubDesc] = useState('');

  const [newCandStudentId, setNewCandStudentId] = useState('');
  const [newCandClubId, setNewCandClubId] = useState('');

  const [newStudentId, setNewStudentId] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [newStudentDept, setNewStudentDept] = useState('Computer Science');
  const [newStudentCampus, setNewStudentCampus] = useState('Main Campus');

  // Fetch Dashboard Data
  const fetchDashboardData = async () => {
    try {
      const res = await fetch('/api/admin/dashboard-data');
      const data = await res.json();
      if (data.success) {
        setDashboardData(data);
        if (!selectedClubId && data.clubs.length > 0) {
          setSelectedClubId(data.clubs[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching admin dashboard data:', err);
    }
  };

  useEffect(() => {
    if (isAdminLoggedIn) {
      fetchDashboardData();
      const interval = setInterval(fetchDashboardData, 3000);
      return () => clearInterval(interval);
    }
  }, [isAdminLoggedIn]);

  // Handle Login
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoading(true);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword.trim()
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.detail || 'Invalid username or password.');
        setLoading(false);
        return;
      }

      sessionStorage.setItem('adminToken', JSON.stringify(data.admin));
      setIsAdminLoggedIn(true);
    } catch (err) {
      setLoginError('Error connecting to backend API.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Logout
  const handleLogout = () => {
    sessionStorage.removeItem('adminToken');
    setIsAdminLoggedIn(false);
  };

  // Trigger feedback alert
  const triggerAlert = (type, message) => {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 4000);
  };

  // Submit Add Club
  const handleAddClub = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/add-club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newClubName.trim(),
          campus: newClubCampus.trim(),
          description: newClubDesc.trim()
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `Club '${data.club.name}' created!`);
        setShowAddClubModal(false);
        setNewClubName('');
        setNewClubDesc('');
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to add club.');
      }
    } catch (err) {
      triggerAlert('error', 'Error creating club.');
    }
  };

  // Submit Add Candidate
  const handleAddCandidate = async (e) => {
    e.preventDefault();
    if (!newCandStudentId || !newCandClubId) {
      triggerAlert('error', 'Please select both a student and an election club.');
      return;
    }

    try {
      const res = await fetch('/api/admin/add-candidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: newCandStudentId,
          club_id: newCandClubId
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `Candidate registered for club successfully!`);
        setShowAddCandidateModal(false);
        setNewCandStudentId('');
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to register candidate.');
      }
    } catch (err) {
      triggerAlert('error', 'Error adding candidate.');
    }
  };

  // Submit Add Student
  const handleAddStudent = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/add-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enrollment_id: newStudentId.trim(),
          name: newStudentName.trim(),
          email: newStudentEmail.trim(),
          department: newStudentDept.trim(),
          campus: newStudentCampus.trim()
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `Student '${data.student.name}' added to registry.`);
        setShowAddStudentModal(false);
        setNewStudentId('');
        setNewStudentName('');
        setNewStudentEmail('');
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to add student.');
      }
    } catch (err) {
      triggerAlert('error', 'Error adding student.');
    }
  };

  // Delete Candidate
  const handleDeleteCandidate = async (candId, candName) => {
    if (!window.confirm(`Are you sure you want to remove candidate '${candName}'?`)) return;

    try {
      const res = await fetch(`/api/admin/delete-candidate/${candId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', 'Candidate removed.');
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to delete candidate.');
      }
    } catch (err) {
      triggerAlert('error', 'Error deleting candidate.');
    }
  };

  const selectedClub = dashboardData.clubs.find(c => c.id === selectedClubId) || dashboardData.clubs[0];

  // 1. If not logged in -> Show Login Card
  if (!isAdminLoggedIn) {
    return (
      <div className="clean-card" style={{ maxWidth: '440px', margin: '3rem auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{ width: '52px', height: '52px', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', borderRadius: 'var(--radius-md)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <Lock size={26} />
          </div>
          <h2 style={{ fontSize: '1.45rem' }}>Admin Console Sign In</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Election Officer Access & Database Administration
          </p>
        </div>

        {loginError && (
          <div className="alert alert-error">
            <AlertCircle size={18} />
            <span>{loginError}</span>
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label className="form-label" htmlFor="adminUser">Username / Admin ID</label>
            <input 
              type="text" 
              id="adminUser"
              className="form-control"
              value={loginUsername}
              onChange={(e) => setLoginUsername(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="adminPass">Password</label>
            <input 
              type="password" 
              id="adminPass"
              className="form-control"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              required
            />
          </div>

          <button 
            type="submit" 
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '0.5rem' }}
            disabled={loading}
          >
            {loading ? 'Authenticating...' : 'Sign In to Dashboard'}
          </button>
        </form>
      </div>
    );
  }

  // 2. Admin Dashboard
  return (
    <div>
      {/* Top Header Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.6rem' }}>Admin Operations Dashboard</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Connected to SQLite Database (<code>data/election.db</code>)
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-secondary" onClick={fetchDashboardData} style={{ fontSize: '0.88rem', padding: '0.5rem 1rem' }}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="btn btn-secondary" onClick={handleLogout} style={{ fontSize: '0.88rem', padding: '0.5rem 1rem' }}>
            <LogOut size={16} /> Log Out
          </button>
        </div>
      </div>

      {/* Alert */}
      {alert && (
        <div className={`alert ${alert.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {alert.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{alert.message}</span>
        </div>
      )}

      {/* METRICS STATS GRID */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-title">Total Votes Cast</div>
          <div className="stat-value" style={{ color: 'var(--primary)' }}>{dashboardData.total_votes}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Active Club Elections</div>
          <div className="stat-value" style={{ color: 'var(--text-main)' }}>{dashboardData.total_clubs}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Registered Students</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>{dashboardData.total_students}</div>
        </div>
      </div>

      {/* ACTION TOOLBAR */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        <button className="btn btn-primary" onClick={() => setShowAddClubModal(true)}>
          <PlusCircle size={18} /> Add Election Club
        </button>
        <button className="btn btn-emerald" onClick={() => {
          if (dashboardData.clubs.length > 0) setNewCandClubId(dashboardData.clubs[0].id);
          setShowAddCandidateModal(true);
        }}>
          <PlusCircle size={18} /> Register Candidate
        </button>
        <button className="btn btn-secondary" onClick={() => setShowAddStudentModal(true)}>
          <PlusCircle size={18} /> Register Student
        </button>
      </div>

      {/* SECTION 1: LIVE LEADERBOARD & CANDIDATE MANAGER */}
      <div className="clean-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ fontSize: '1.3rem' }}>📊 Live Leaderboard & Candidate Manager</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Real-time vote tallies and candidate standings per club election.
            </p>
          </div>

          <div>
            <select 
              className="form-control" 
              value={selectedClubId} 
              onChange={(e) => setSelectedClubId(e.target.value)}
              style={{ minWidth: '240px' }}
            >
              {dashboardData.clubs.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.campus})
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedClub ? (
          <div>
            <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
              <strong>{selectedClub.name}</strong> • 📍 {selectedClub.campus} • 🗳️ {selectedClub.votes_cast || 0} Total Votes
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {selectedClub.candidates && selectedClub.candidates.length > 0 ? (
                selectedClub.candidates.map(cand => {
                  const clubTotalVotes = Math.max(1, selectedClub.votes_cast || 1);
                  const pct = ((cand.votes / clubTotalVotes) * 100).toFixed(1);

                  return (
                    <div 
                      key={cand.id}
                      style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <div>
                          <strong style={{ fontSize: '1.05rem' }}>{cand.name}</strong>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: '10px' }}>
                            ({cand.student_id} • {cand.department})
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span style={{ fontWeight: 800, color: 'var(--primary)', fontSize: '1.1rem' }}>
                            {cand.votes} Votes ({pct}%)
                          </span>
                          <button 
                            className="btn btn-secondary" 
                            style={{ padding: '4px 8px', color: 'var(--danger)' }}
                            onClick={() => handleDeleteCandidate(cand.id, cand.name)}
                            title="Remove Candidate"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Vote Progress Bar */}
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
                <p style={{ color: 'var(--text-muted)' }}>No candidates assigned to this election yet.</p>
              )}
            </div>
          </div>
        ) : (
          <p style={{ color: 'var(--text-muted)' }}>No active election selected.</p>
        )}
      </div>

      {/* SECTION 2: VOTER TURNOUT AUDIT LOG TABLE (WITH STUDENT IDs) */}
      <div className="clean-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <h3 style={{ fontSize: '1.3rem' }}>🪪 Verified Voter Records & Turnout Log</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Real-time audit log of cast votes with Student Enrollment IDs.
            </p>
          </div>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--primary)' }}>
            {dashboardData.voter_logs.length} Total Cast Ballots
          </span>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Receipt Code</th>
                <th>Student ID</th>
                <th>Voter Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Club Election</th>
                <th>Candidate Voted</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {dashboardData.voter_logs && dashboardData.voter_logs.length > 0 ? (
                dashboardData.voter_logs.map(log => (
                  <tr key={log.vote_id}>
                    <td><code style={{ color: 'var(--success)' }}>{log.vote_id}</code></td>
                    <td><strong>{log.student_id}</strong></td>
                    <td>{log.student_name}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{log.student_email || '—'}</td>
                    <td>{log.student_department || '—'}</td>
                    <td>{log.club_name}</td>
                    <td><span style={{ color: 'var(--primary)', fontWeight: 600 }}>{log.candidate_name}</span></td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{log.voted_at}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No votes cast in the database yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: ADD CLUB */}
      {showAddClubModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <h3 style={{ fontSize: '1.3rem', marginBottom: '1rem' }}>➕ Create New Election Club</h3>
            <form onSubmit={handleAddClub}>
              <div className="form-group">
                <label className="form-label">Club Name *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Finance & Economics Society"
                  value={newClubName}
                  onChange={(e) => setNewClubName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Campus *</label>
                <select 
                  className="form-control"
                  value={newClubCampus}
                  onChange={(e) => setNewClubCampus(e.target.value)}
                >
                  <option value="Main Campus">Main Campus</option>
                  <option value="North Campus">North Campus</option>
                  <option value="South Campus">South Campus</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea 
                  className="form-control" 
                  rows={3} 
                  placeholder="Club mandate and election description..."
                  value={newClubDesc}
                  onChange={(e) => setNewClubDesc(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddClubModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Club
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD CANDIDATE */}
      {showAddCandidateModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <h3 style={{ fontSize: '1.3rem', marginBottom: '1rem' }}>➕ Register Student as Candidate</h3>
            <form onSubmit={handleAddCandidate}>
              <div className="form-group">
                <label className="form-label">Select Registered Student *</label>
                <select 
                  className="form-control"
                  value={newCandStudentId}
                  onChange={(e) => setNewCandStudentId(e.target.value)}
                  required
                >
                  <option value="">-- Choose Student --</option>
                  {dashboardData.students.map(s => (
                    <option key={s.enrollment_id} value={s.enrollment_id}>
                      {s.name} ({s.enrollment_id} - {s.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Election Club *</label>
                <select 
                  className="form-control"
                  value={newCandClubId}
                  onChange={(e) => setNewCandClubId(e.target.value)}
                  required
                >
                  {dashboardData.clubs.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.campus})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddCandidateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-emerald">
                  Register Candidate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD STUDENT */}
      {showAddStudentModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <h3 style={{ fontSize: '1.3rem', marginBottom: '1rem' }}>➕ Register New Student</h3>
            <form onSubmit={handleAddStudent}>
              <div className="form-group">
                <label className="form-label">Enrollment ID / Student ID *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. 0801CS211050"
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Alex Turner"
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Email (Gmail / Campus ID)</label>
                <input 
                  type="email" 
                  className="form-control" 
                  placeholder="e.g. alex@campus.edu"
                  value={newStudentEmail}
                  onChange={(e) => setNewStudentEmail(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Department</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Mechanical Engineering"
                  value={newStudentDept}
                  onChange={(e) => setNewStudentDept(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Campus</label>
                <select 
                  className="form-control"
                  value={newStudentCampus}
                  onChange={(e) => setNewStudentCampus(e.target.value)}
                >
                  <option value="Main Campus">Main Campus</option>
                  <option value="North Campus">North Campus</option>
                  <option value="South Campus">South Campus</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddStudentModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
