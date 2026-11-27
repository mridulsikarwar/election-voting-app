import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  UserPlus, 
  Mail, 
  Trash2, 
  CheckCircle, 
  XCircle, 
  RefreshCw, 
  Clock, 
  UserCheck, 
  AlertCircle,
  Sparkles,
  Edit2,
  Lock,
  Search,
  Settings,
  Key,
  Save,
  Globe,
  Sliders,
  RotateCcw,
  UserX,
  Vote,
  LogOut
} from 'lucide-react';
import { superadminApi } from './api/superadminApi';
import AlertBanner from './components/common/AlertBanner';
import { formatTimestamp } from './utils/dateFormatter';

const DEFAULT_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export default function SuperadminApp() {
  const [superadminUser, setSuperadminUser] = useState(() => {
    try {
      const raw = sessionStorage.getItem('superadminUser');
      const token = sessionStorage.getItem('superadminAuthToken');
      if (!raw || raw === 'undefined' || raw === 'null' || !token) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch {
      return null;
    }
  });
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const googleBtnRef = useRef(null);

  const [activeTab, setActiveTab] = useState('admins'); // 'admins' | 'requests' | 'voters' | 'settings'
  const [admins, setAdmins] = useState([]);
  const [requests, setRequests] = useState([]);
  const [voterTurnouts, setVoterTurnouts] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  // Search & Filter state
  const [adminSearch, setAdminSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all');
  const [voterSearch, setVoterSearch] = useState('');
  const [voterCampusFilter, setVoterCampusFilter] = useState('all');
  const [voterClubFilter, setVoterClubFilter] = useState('all');

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('admin');

  // Voter Vote Reset Modal State
  const [voterToReset, setVoterToReset] = useState(null);
  const [resettingVote, setResettingVote] = useState(false);

  // Full Election / Candidate Count Reset Modal State
  const [showResetElectionModal, setShowResetElectionModal] = useState(false);
  const [resettingElection, setResettingElection] = useState(false);

  // Google OAuth Settings State
  const [googleClientId, setGoogleClientId] = useState(() => {
    try {
      return localStorage.getItem('google_client_id') || import.meta.env.VITE_GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID;
    } catch {
      return import.meta.env.VITE_GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID;
    }
  });

  const triggerAlert = (type, message) => {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 4500);
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    if (!googleClientId.trim()) {
      triggerAlert('error', 'Google Client ID cannot be empty.');
      return;
    }
    try {
      localStorage.setItem('google_client_id', googleClientId.trim());
      triggerAlert('success', '✓ Google OAuth 2.0 Client ID updated successfully.');
    } catch (err) {
      triggerAlert('error', 'Failed to save settings to localStorage.');
    }
  };

  const handleResetClientId = () => {
    setGoogleClientId(DEFAULT_CLIENT_ID);
    try {
      localStorage.setItem('google_client_id', DEFAULT_CLIENT_ID);
      triggerAlert('success', '✓ Reset Google OAuth Client ID to default.');
    } catch {}
  };

  const handleSuperadminSignOut = () => {
    try {
      sessionStorage.removeItem('superadminUser');
      sessionStorage.removeItem('superadminAuthToken');
    } catch {}
    setSuperadminUser(null);
    setAdmins([]);
    setRequests([]);
    setVoterTurnouts([]);
    setCandidates([]);
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  };

  const handleGoogleLogin = async (credential) => {
    setLoginLoading(true);
    setLoginError('');
    try {
      const data = await superadminApi.googleLogin(credential);
      if (!data.success || !data.token) {
        setLoginError(data.detail || 'Superadmin verification failed.');
        return;
      }
      sessionStorage.setItem('superadminAuthToken', data.token);
      sessionStorage.setItem('superadminUser', JSON.stringify(data.superadmin));
      setSuperadminUser(data.superadmin);
    } catch (err) {
      setLoginError(err.message || 'Access denied: Superadmin Google account required.');
    } finally {
      setLoginLoading(false);
    }
  };

  // Initialize Google Sign-In button when unauthenticated
  useEffect(() => {
    if (superadminUser) return;
    let attempts = 0;
    const renderBtn = () => {
      attempts++;
      if (window.google?.accounts?.id && googleBtnRef.current && googleClientId) {
        try {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: (res) => {
              if (res?.credential) handleGoogleLogin(res.credential);
              else setLoginError('Google Sign-In was cancelled.');
            },
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          googleBtnRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleBtnRef.current, {
            theme: 'filled_blue',
            size: 'large',
            shape: 'rectangular',
            text: 'signin_with',
            width: 260,
          });
          return true;
        } catch {}
      }
      return false;
    };
    renderBtn();
    const interval = setInterval(() => {
      if (renderBtn() || attempts >= 20) clearInterval(interval);
    }, 350);
    return () => clearInterval(interval);
  }, [superadminUser, googleClientId]);

  // Fetch all admins, request tickets, voter turnouts, and candidates
  const loadData = async () => {
    if (!superadminUser) return;
    setLoading(true);
    try {
      const [adminsRes, requestsRes, turnoutsRes, candidatesRes] = await Promise.all([
        superadminApi.getAdmins(),
        superadminApi.getRequests(),
        superadminApi.getVoterTurnouts(),
        superadminApi.getCandidates()
      ]);

      if (adminsRes.success) {
        setAdmins(adminsRes.admins || []);
      }
      if (requestsRes.success) {
        setRequests(requestsRes.tickets || []);
      }
      if (turnoutsRes.success) {
        setVoterTurnouts(turnoutsRes.turnouts || []);
      }
      if (candidatesRes.success) {
        setCandidates(candidatesRes.candidates || []);
      }
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        handleSuperadminSignOut();
        setLoginError(err.message || 'Session expired. Please sign in with Google again.');
      } else {
        console.error('Error fetching superadmin data:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!superadminUser) return;
    loadData();
    const interval = setInterval(() => {
      if (!document.hidden) {
        loadData();
      }
    }, 12000);
    return () => clearInterval(interval);
  }, [superadminUser]);

  // Add Admin Handler
  const handleAddAdmin = async (e) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) {
      triggerAlert('error', 'Google Email is required.');
      return;
    }

    try {
      const data = await superadminApi.addAdmin({
        email: newAdminEmail.trim(),
        full_name: newAdminName.trim() || undefined,
        role: newAdminRole
      });

      if (data.success) {
        triggerAlert('success', `✓ Administrator '${data.admin.email}' authorized successfully!`);
        setShowAddModal(false);
        setNewAdminEmail('');
        setNewAdminName('');
        setNewAdminRole('admin');
        loadData();
      } else {
        triggerAlert('error', data.detail || 'Failed to add administrator.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error creating administrator.');
    }
  };

  // Toggle Admin Status
  const handleToggleAdminStatus = async (admin) => {
    const newStatus = admin.is_active === 1 ? 0 : 1;
    try {
      const data = await superadminApi.updateAdmin(admin.id, { is_active: newStatus });
      if (data.success) {
        triggerAlert('success', `✓ Administrator status updated.`);
        loadData();
      } else {
        triggerAlert('error', data.detail || 'Failed to update status.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error updating administrator.');
    }
  };

  // Delete Admin Handler
  const handleDeleteAdmin = async (adminId, email) => {
    if (!window.confirm(`Are you sure you want to revoke admin access for '${email}'?`)) return;

    try {
      const data = await superadminApi.deleteAdmin(adminId);
      if (data.success) {
        triggerAlert('success', `✓ Admin access revoked for '${email}'.`);
        loadData();
      } else {
        triggerAlert('error', data.detail || 'Failed to remove admin.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error deleting admin.');
    }
  };

  // Approve Ticket Handler
  const handleApproveTicket = async (ticketId, email) => {
    try {
      const data = await superadminApi.approveRequest(ticketId);
      if (data.success) {
        triggerAlert('success', `✓ Granted admin access to '${email}'!`);
        loadData();
      } else {
        triggerAlert('error', data.detail || 'Failed to approve request.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error approving ticket.');
    }
  };

  // Reject Ticket Handler
  const handleRejectTicket = async (ticketId) => {
    try {
      const data = await superadminApi.rejectRequest(ticketId);
      if (data.success) {
        triggerAlert('warning', `Ticket marked as rejected.`);
        loadData();
      } else {
        triggerAlert('error', data.detail || 'Failed to reject request.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error rejecting ticket.');
    }
  };

  // Delete Ticket Handler
  const handleDeleteTicket = async (ticketId) => {
    if (!window.confirm('Are you sure you want to delete this ticket?')) return;
    try {
      const data = await superadminApi.deleteRequest(ticketId);
      if (data.success) {
        triggerAlert('success', 'Ticket deleted.');
        loadData();
      } else {
        triggerAlert('error', data.detail || 'Failed to delete ticket.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error deleting ticket.');
    }
  };

  // Reset Voter Vote Handler (deducts from candidate vote bank and restores voter eligibility)
  const handleConfirmResetVoterVote = async () => {
    if (!voterToReset) return;
    setResettingVote(true);
    try {
      let data;
      if (voterToReset.vote_id) {
        data = await superadminApi.resetVoteById(voterToReset.vote_id);
      } else {
        data = await superadminApi.resetVoterVotes(voterToReset.student_id);
      }

      if (data.success) {
        triggerAlert('success', `✓ ${data.message}`);
        setVoterToReset(null);
        loadData();
      } else {
        triggerAlert('error', data.detail || data.message || 'Failed to reset voter vote.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error resetting voter vote.');
    } finally {
      setResettingVote(false);
    }
  };

  const handleConfirmResetElection = async () => {
    setResettingElection(true);
    try {
      const targetCampus = voterCampusFilter !== 'all' ? voterCampusFilter : '';
      const data = await superadminApi.resetElection(targetCampus);
      if (data.success) {
        triggerAlert('success', `✓ ${data.message}`);
        setShowResetElectionModal(false);
        loadData();
      } else {
        triggerAlert('error', data.detail || data.message || 'Failed to reset election.');
      }
    } catch (err) {
      triggerAlert('error', err.message || 'Error resetting election.');
    } finally {
      setResettingElection(false);
    }
  };

  // Filtered lists with robust null safety
  const filteredAdmins = admins.filter(a => {
    const email = a?.email || '';
    const fullName = a?.full_name || '';
    const search = (adminSearch || '').toLowerCase();
    return email.toLowerCase().includes(search) || fullName.toLowerCase().includes(search);
  });

  const pendingRequestsCount = requests.filter(r => (r?.status || '').toLowerCase() === 'pending').length;

  const filteredRequests = requests.filter(r => {
    if (ticketStatusFilter === 'all') return true;
    return (r?.status || '').toLowerCase() === ticketStatusFilter.toLowerCase();
  });

  // Extract unique filter dropdown values from voter turnouts
  const voterCampuses = Array.from(
    new Set(voterTurnouts.map(v => v.student_campus || v.club_campus).filter(Boolean))
  );

  const voterClubs = Array.from(
    new Set(voterTurnouts.map(v => v.club_name).filter(Boolean))
  );

  const filteredTurnouts = voterTurnouts.filter(v => {
    const name = v?.student_name || '';
    const sid = v?.student_id || '';
    const email = v?.student_email || '';
    const club = v?.club_name || '';
    const campus = v?.student_campus || v?.club_campus || '';
    const position = v?.position || '';
    const vid = v?.vote_id || '';
    const search = (voterSearch || '').toLowerCase();
    const matchesSearch = name.toLowerCase().includes(search) || 
                          sid.toLowerCase().includes(search) || 
                          email.toLowerCase().includes(search) || 
                          club.toLowerCase().includes(search) ||
                          campus.toLowerCase().includes(search) ||
                          position.toLowerCase().includes(search) ||
                          vid.toLowerCase().includes(search);
    const matchesCampus = voterCampusFilter === 'all' || campus.toLowerCase() === voterCampusFilter.toLowerCase();
    const matchesClub = voterClubFilter === 'all' || club.toLowerCase() === voterClubFilter.toLowerCase();
    return matchesSearch && matchesCampus && matchesClub;
  });

  const totalCandidateVotes = candidates.reduce((sum, c) => sum + (c.votes_count || 0), 0);

  return (
    <div className="app-page-layout" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-body)' }}>
      {/* SUPERADMIN PORTAL HEADER */}
      <header className="app-header">
        <div className="container header-flex">
          <div className="brand" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img 
              src="/pw-logo.png" 
              alt="PW Logo" 
              style={{ width: '36px', height: '36px', objectFit: 'contain', borderRadius: '50%', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }} 
            />
            <div>
              <h1 className="brand-title">Superadmin Management Portal</h1>
              <div className="brand-subtitle">Standalone Port 5174 • Master Admin Registry, Voter Vote Reset & Access Desk</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {superadminUser && (
              <>
                <span style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  padding: '5px 10px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--primary-border)'
                }}>
                  {superadminUser.full_name || superadminUser.email}
                </span>
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  onClick={loadData}
                  disabled={loading}
                  style={{ fontSize: '0.8rem', padding: '5px 10px' }}
                  title="Refresh database records"
                >
                  <RefreshCw size={13} className={loading ? 'pulse-dot' : ''} /> Refresh
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSuperadminSignOut}
                  style={{ fontSize: '0.8rem', padding: '5px 10px' }}
                  title="Sign out of Superadmin Portal"
                >
                  <LogOut size={13} /> Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* MAIN SCROLLABLE CONTENT AREA */}
      <main className="app-main-content">
        <div className="app-content-inner">
          {!superadminUser ? (
            <div className="clean-card" style={{ maxWidth: '420px', margin: '3rem auto', padding: '2rem', textAlign: 'center' }}>
              <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                <Lock size={24} />
              </div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.4rem' }}>Superadmin Authentication</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
                Sign in with an authorized <strong>Superadmin</strong> Google account to manage admins, view turnouts, and reset ballots.
              </p>
              {loginError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-sm)', fontSize: '0.82rem', fontWeight: 600, marginBottom: '1rem' }}>
                  {loginError}
                </div>
              )}
              <div ref={googleBtnRef} style={{ minHeight: '42px', display: 'flex', justifyContent: 'center', marginBottom: '0.75rem' }} />
              {!googleClientId && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const entered = window.prompt('Enter your Google OAuth Client ID (VITE_GOOGLE_CLIENT_ID):', '');
                    if (entered && entered.trim()) {
                      localStorage.setItem('google_client_id', entered.trim());
                      setGoogleClientId(entered.trim());
                      setLoginError('');
                    }
                  }}
                  style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }}
                >
                  Configure Google Client ID
                </button>
              )}
              {loginLoading && <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Verifying Google credentials...</div>}
            </div>
          ) : (
            <>
          <AlertBanner alert={alert} />

          {/* Top Quick Stats Grid */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-title">Authorized Admin Accounts</div>
              <div className="stat-value" style={{ color: 'var(--primary)' }}>{admins.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-title">Pending Access Tickets</div>
              <div className="stat-value" style={{ color: pendingRequestsCount > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>
                {pendingRequestsCount}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-title">Total Ballots Cast by Voters</div>
              <div className="stat-value" style={{ color: 'var(--primary)' }}>{voterTurnouts.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-title">Total Votes in Candidate Bank</div>
              <div className="stat-value" style={{ color: 'var(--success)' }}>{totalCandidateVotes}</div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '1rem' }}>
            <div className="nav-tabs">
              <button 
                type="button"
                className={`nav-tab-btn ${activeTab === 'admins' ? 'active' : ''}`}
                onClick={() => setActiveTab('admins')}
              >
                <UserCheck size={15} /> Authorized Admins ({admins.length})
              </button>
              <button 
                type="button"
                className={`nav-tab-btn ${activeTab === 'requests' ? 'active' : ''}`}
                onClick={() => setActiveTab('requests')}
              >
                <Mail size={15} /> Access Requests {pendingRequestsCount > 0 && <span style={{ background: 'var(--danger)', color: '#fff', borderRadius: '10px', padding: '1px 6px', fontSize: '0.7rem' }}>{pendingRequestsCount}</span>}
              </button>
              <button 
                type="button"
                className={`nav-tab-btn ${activeTab === 'voters' ? 'active' : ''}`}
                onClick={() => setActiveTab('voters')}
              >
                <Vote size={15} /> Voter Turnouts ({voterTurnouts.length})
              </button>
              <button 
                type="button"
                className={`nav-tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                <Settings size={15} /> Google OAuth Settings
              </button>
            </div>

            {activeTab === 'admins' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAddModal(true)}
              >
                <UserPlus size={15} /> + Add Authorized Admin Email
              </button>
            )}
          </div>

          {/* ================= TAB 1: AUTHORIZED ADMINS TABLE ================= */}
          {activeTab === 'admins' && (
            <div className="clean-card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Authorized Administrator Google Accounts</h2>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    Admins listed below can sign in to the main election portal directly using Google OAuth.
                  </p>
                </div>

                <div style={{ position: 'relative', width: '220px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '8px', top: '9px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search by email or name..."
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    style={{ paddingLeft: '28px', fontSize: '0.8rem' }}
                  />
                </div>
              </div>

              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Admin ID</th>
                      <th>Google Email Address</th>
                      <th>Full Name / Faculty</th>
                      <th>Role</th>
                      <th>Access Status</th>
                      <th>Created</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAdmins.length > 0 ? (
                      filteredAdmins.map((admin) => (
                        <tr key={admin.id}>
                          <td><code>{admin.id}</code></td>
                          <td>
                            <strong>{admin.email || 'No email registered'}</strong>
                          </td>
                          <td>{admin.full_name || '—'}</td>
                          <td>
                            <span style={{ 
                              fontSize: '0.72rem', 
                              padding: '2px 8px', 
                              borderRadius: 'var(--radius-full)', 
                              background: admin.role === 'superadmin' ? 'var(--primary-light)' : 'var(--bg-surface-subtle)',
                              color: admin.role === 'superadmin' ? 'var(--primary)' : 'var(--text-secondary)',
                              fontWeight: 600,
                              textTransform: 'uppercase'
                            }}>
                              {admin.role || 'admin'}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => handleToggleAdminStatus(admin)}
                              style={{
                                border: 'none',
                                background: admin.is_active === 1 ? 'var(--success-light)' : 'var(--danger-light)',
                                color: admin.is_active === 1 ? 'var(--success)' : 'var(--danger)',
                                padding: '3px 8px',
                                borderRadius: 'var(--radius-full)',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                              title="Click to toggle active status"
                            >
                              {admin.is_active === 1 ? '● Active' : '○ Disabled'}
                            </button>
                          </td>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {formatTimestamp(admin.created_at, { dateOnly: true })}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => handleDeleteAdmin(admin.id, admin.email || admin.id)}
                              style={{ padding: '3px 8px', fontSize: '0.75rem', color: 'var(--danger)', borderColor: 'var(--danger-border)' }}
                              title="Delete Admin"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          No authorized administrator accounts found. Add one above or approve a request.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 2: ACCESS REQUEST TICKETS ================= */}
          {activeTab === 'requests' && (
            <div className="clean-card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Admin Onboarding & Access Request Tickets</h2>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    Review access requests submitted by university faculty and election staff.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  {['all', 'pending', 'approved', 'rejected'].map(status => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setTicketStatusFilter(status)}
                      style={{
                        padding: '3px 9px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        textTransform: 'capitalize',
                        border: '1px solid var(--border-subtle)',
                        background: ticketStatusFilter === status ? 'var(--primary)' : 'var(--bg-surface)',
                        color: ticketStatusFilter === status ? '#fff' : 'var(--text-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Ticket ID</th>
                      <th>Google Email</th>
                      <th>Requester Name</th>
                      <th>Department</th>
                      <th>Reason / Note</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.length > 0 ? (
                      filteredRequests.map(ticket => (
                        <tr key={ticket.id}>
                          <td><code>{ticket.id}</code></td>
                          <td><strong>{ticket.email}</strong></td>
                          <td>{ticket.name}</td>
                          <td>{ticket.department || '—'}</td>
                          <td style={{ maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ticket.reason}>
                            {ticket.reason || '—'}
                          </td>
                          <td>
                            <span style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 'var(--radius-full)',
                              background: ticket.status === 'pending' ? 'var(--warning-light)' : ticket.status === 'approved' ? 'var(--success-light)' : 'var(--danger-light)',
                              color: ticket.status === 'pending' ? 'var(--warning)' : ticket.status === 'approved' ? 'var(--success)' : 'var(--danger)',
                              textTransform: 'capitalize'
                            }}>
                              {ticket.status}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {formatTimestamp(ticket.created_at)}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '4px' }}>
                              {ticket.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-emerald"
                                    onClick={() => handleApproveTicket(ticket.id, ticket.email)}
                                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                                    title="Approve & Grant Admin Access"
                                  >
                                    <CheckCircle size={12} /> Approve
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => handleRejectTicket(ticket.id)}
                                    style={{ padding: '3px 8px', fontSize: '0.72rem', color: 'var(--danger)' }}
                                    title="Reject Request"
                                  >
                                    <XCircle size={12} /> Reject
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => handleDeleteTicket(ticket.id)}
                                style={{ padding: '3px 6px', fontSize: '0.72rem', color: 'var(--text-muted)' }}
                                title="Delete Ticket"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          No request tickets found for status '{ticketStatusFilter}'.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 3: ANONYMIZED VOTER TURNOUT & BALLOT RESET ================= */}
          {activeTab === 'voters' && (
            <div className="clean-card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>🪪 Live Voter Turnout & Ballot Reset</h2>
                    <span style={{ fontSize: '0.72rem', background: 'var(--primary-light)', color: 'var(--primary)', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>
                      Secret Ballot Enforced
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '4px' }}>
                    Participation audit trail showing which students have voted in each club & office (candidate choices are never stored or visible).
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {voterCampuses.length > 0 && (
                    <select
                      className="form-control"
                      value={voterCampusFilter}
                      onChange={(e) => setVoterCampusFilter(e.target.value)}
                      style={{ fontSize: '0.8rem', padding: '5px 10px', minWidth: '130px' }}
                    >
                      <option value="all">All Campuses</option>
                      {voterCampuses.map(campus => (
                        <option key={campus} value={campus}>{campus}</option>
                      ))}
                    </select>
                  )}

                  {voterClubs.length > 0 && (
                    <select
                      className="form-control"
                      value={voterClubFilter}
                      onChange={(e) => setVoterClubFilter(e.target.value)}
                      style={{ fontSize: '0.8rem', padding: '5px 10px', minWidth: '130px' }}
                    >
                      <option value="all">All Clubs</option>
                      {voterClubs.map(club => (
                        <option key={club} value={club}>{club}</option>
                      ))}
                    </select>
                  )}

                  <div style={{ position: 'relative', width: '220px' }}>
                    <Search size={14} style={{ position: 'absolute', left: '8px', top: '9px', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Search voter, club, receipt..."
                      value={voterSearch}
                      onChange={(e) => setVoterSearch(e.target.value)}
                      style={{ paddingLeft: '28px', fontSize: '0.8rem' }}
                    />
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowResetElectionModal(true)}
                    style={{
                      fontSize: '0.78rem',
                      padding: '5px 10px',
                      color: 'var(--danger)',
                      borderColor: 'var(--danger-border, #fecaca)',
                      background: '#fef2f2'
                    }}
                    title="Clear all turnout votes and reset candidate counts to 0"
                  >
                    <RotateCcw size={13} /> Reset All Votes & Counts
                  </button>
                </div>
              </div>

              {/* Sub-header metric bar */}
              <div style={{ display: 'flex', gap: '15px', alignItems: 'center', background: 'var(--bg-surface-subtle)', padding: '8px 12px', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                <span>Total Recorded Ballots: <strong style={{ color: 'var(--text-main)' }}>{voterTurnouts.length}</strong></span>
                <span>•</span>
                <span>Filtered Results: <strong style={{ color: 'var(--primary)' }}>{filteredTurnouts.length}</strong></span>
                {(voterSearch || voterCampusFilter !== 'all' || voterClubFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoterSearch('');
                      setVoterCampusFilter('all');
                      setVoterClubFilter('all');
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.75rem', cursor: 'pointer', marginLeft: 'auto', textDecoration: 'underline' }}
                  >
                    Clear Filters
                  </button>
                )}
              </div>

              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Receipt Code</th>
                      <th>Voter (Student)</th>
                      <th>Department & Campus</th>
                      <th>Club Election</th>
                      <th>Office / Position</th>
                      <th>Timestamp</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTurnouts.length > 0 ? (
                      filteredTurnouts.map((v) => (
                        <tr key={v.vote_id}>
                          <td><code style={{ color: 'var(--success)', fontSize: '0.78rem' }}>{v.vote_id}</code></td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{v.student_name}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                              <code style={{ fontSize: '0.72rem', background: 'var(--bg-surface-subtle)', padding: '1px 4px', borderRadius: '3px' }}>
                                {v.student_id}
                              </code>
                              {v.student_email && (
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{v.student_email}</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div>{v.student_department || '—'}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📍 {v.student_campus}</div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600 }}>{v.club_name}</span>
                          </td>
                          <td>
                            <span style={{
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              padding: '3px 9px',
                              borderRadius: 'var(--radius-full)',
                              background: (v.position === 'Vice President') ? '#ccfbf1' : 'var(--primary-light)',
                              color: (v.position === 'Vice President') ? '#0f766e' : 'var(--primary)',
                              border: `1px solid ${(v.position === 'Vice President') ? '#99f6e4' : 'var(--primary-border)'}`
                            }}>
                              {v.position === 'Vice President' ? 'Vice President' : 'President'}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {formatTimestamp(v.voted_at)}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => setVoterToReset(v)}
                              style={{ 
                                padding: '4px 10px', 
                                fontSize: '0.75rem', 
                                color: 'var(--warning)', 
                                borderColor: 'var(--warning-border)' 
                              }}
                              title={`Reset participation record for ${v.student_name} in ${v.club_name}`}
                            >
                              <RotateCcw size={13} /> Reset Ballot
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          No voter ballots matching query.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 4: GOOGLE OAUTH & SYSTEM SETTINGS ================= */}
          {activeTab === 'settings' && (
            <div className="clean-card" style={{ padding: '1.5rem', maxWidth: '750px', margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.25rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-subtle)' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: 'var(--radius-md)', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Key size={20} />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Google OAuth 2.0 Client Configuration</h2>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    Configure the shared Google Client ID used by the Voter Portal and Admin Sign-In.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveSettings}>
                <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                  <label className="form-label" htmlFor="googleClientIdInput" style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                    Google OAuth 2.0 Web Client ID *
                  </label>
                  <input
                    type="text"
                    id="googleClientIdInput"
                    className="form-control"
                    value={googleClientId}
                    onChange={(e) => setGoogleClientId(e.target.value)}
                    placeholder="e.g. 374708726653-rl5217itnoic8sdm0ql2952ggqpn7qtv.apps.googleusercontent.com"
                    style={{ fontSize: '0.85rem', fontFamily: 'monospace', padding: '8px 12px' }}
                    required
                  />
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block', marginTop: '4px' }}>
                    Obtained from Google Cloud Console &rarr; APIs & Services &rarr; Credentials &rarr; OAuth 2.0 Client IDs.
                  </small>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '1.5rem' }}>
                  <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px' }}>
                    <Save size={14} /> Save Configuration
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleResetClientId}
                    style={{ padding: '8px 14px' }}
                    title="Reset to default project Client ID"
                  >
                    Reset to Default
                  </button>
                </div>
              </form>

              {/* Authorized Origins & URI Guidance */}
              <div style={{ background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-md)', padding: '1.15rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  <Globe size={15} color="var(--primary)" /> Required Authorized JavaScript Origins (Google Cloud Console):
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                  Ensure your Google OAuth 2.0 Client credentials authorize the following origins in the Google Cloud Console:
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-surface)', padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                    <code>http://localhost:5173</code>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Main Election App (Voter & Admin)</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-surface)', padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                    <code>http://localhost:5174</code>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Superadmin Portal</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-surface)', padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                    <code>http://127.0.0.1:8000</code>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>FastAPI Backend API</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= MODAL: ADD ADMIN EMAIL ================= */}
          {showAddModal && (
            <div className="modal-overlay">
              <div className="modal-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Add Authorized Admin Google Account</h3>
                  <button 
                    type="button" 
                    className="btn btn-secondary"
                    onClick={() => setShowAddModal(false)}
                    style={{ padding: '2px 8px', fontSize: '0.8rem' }}
                  >
                    ✕
                  </button>
                </div>

                <form onSubmit={handleAddAdmin}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="adminEmail">Google Account Email *</label>
                    <input
                      type="email"
                      id="adminEmail"
                      className="form-control"
                      placeholder="e.g. officer.john@campus.edu"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      required
                    />
                    <small style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'block', marginTop: '3px' }}>
                      The administrator will sign in with this exact Google account.
                    </small>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="adminFullName">Full Name / Title (Optional)</label>
                    <input
                      type="text"
                      id="adminFullName"
                      className="form-control"
                      placeholder="e.g. Dr. John Smith (Dean of Students)"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="adminRoleSelect">Role</label>
                    <select
                      id="adminRoleSelect"
                      className="form-control"
                      value={newAdminRole}
                      onChange={(e) => setNewAdminRole(e.target.value)}
                    >
                      <option value="admin">Election Administrator (admin)</option>
                      <option value="superadmin">Super Administrator (superadmin)</option>
                      <option value="officer">Election Officer (officer)</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '1.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setShowAddModal(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                    >
                      <CheckCircle size={14} /> Authorize Admin Email
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ================= MODAL: RESET VOTER VOTE CONFIRMATION ================= */}
          {voterToReset && (
            <div className="modal-overlay">
              <div className="modal-card" style={{ maxWidth: '480px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem', color: 'var(--warning)' }}>
                  <RotateCcw size={24} />
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    Reset Voter Participation Record
                  </h3>
                </div>

                <div style={{ background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1.25rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Voter Name:</span>{' '}
                    <strong style={{ fontSize: '0.95rem' }}>{voterToReset.student_name}</strong>
                  </div>
                  <div style={{ marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Student / Enrollment ID:</span>{' '}
                    <code>{voterToReset.student_id}</code>
                  </div>
                  <div style={{ marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Campus Location:</span>{' '}
                    <span>📍 {voterToReset.student_campus}</span>
                  </div>
                  <div style={{ marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Club Election:</span>{' '}
                    <span style={{ fontWeight: 600 }}>{voterToReset.club_name}</span>
                  </div>
                  <div style={{ marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Office / Position:</span>{' '}
                    <span style={{ fontWeight: 600 }}>{voterToReset.position || 'President'}</span>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Receipt Code:</span>{' '}
                    <code style={{ color: 'var(--success)' }}>{voterToReset.vote_id}</code>
                  </div>
                </div>

                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: '1.4' }}>
                  Are you sure you want to reset this voter's participation record? This action will:
                  <ul style={{ margin: '8px 0 0 1.25rem', padding: 0 }}>
                    <li><strong>Restore eligibility</strong> for <strong>{voterToReset.student_name}</strong> to vote again for <strong>{voterToReset.position || 'President'}</strong> in the {voterToReset.club_name} election.</li>
                    <li>Permanently remove the participation record from turnout logs while preserving strict ballot secrecy.</li>
                  </ul>
                </p>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setVoterToReset(null)}
                    disabled={resettingVote}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleConfirmResetVoterVote}
                    disabled={resettingVote}
                    style={{ background: 'var(--warning)', borderColor: 'var(--warning)', color: '#000' }}
                  >
                    {resettingVote ? 'Resetting...' : 'Yes, Reset Voter Ballot'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= MODAL: RESET ALL VOTES & CANDIDATE COUNTS ================= */}
          {showResetElectionModal && (
            <div className="modal-overlay">
              <div className="modal-card" style={{ maxWidth: '480px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem', color: 'var(--danger)' }}>
                  <AlertCircle size={24} />
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    Reset All Votes & Candidate Counts to 0
                  </h3>
                </div>

                <div style={{ background: '#fef2f2', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1.15rem', border: '1px solid #fecaca', fontSize: '0.85rem', color: '#991b1b' }}>
                  <strong>Scope:</strong>{' '}
                  {voterCampusFilter !== 'all' ? `${voterCampusFilter} only` : 'ALL Campuses'}
                </div>

                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: '1.45' }}>
                  This will permanently clear the database election tallies so you can start fresh:
                  <ul style={{ margin: '8px 0 0 1.25rem', padding: 0 }}>
                    <li>Delete all recorded voter turnout rows from <code>votes</code> ({voterCampusFilter !== 'all' ? voterCampusFilter : 'all campuses'}).</li>
                    <li>Reset <code>candidates.votes_count</code> back to <strong>0</strong> for all matching candidates.</li>
                    <li>Allow every student to cast a fresh ballot.</li>
                  </ul>
                </p>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowResetElectionModal(false)}
                    disabled={resettingElection}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleConfirmResetElection}
                    disabled={resettingElection}
                    style={{ background: 'var(--danger)', borderColor: 'var(--danger)', color: '#fff' }}
                  >
                    {resettingElection ? 'Resetting to 0...' : 'Confirm Reset to 0'}
                  </button>
                </div>
              </div>
            </div>
          )}

            </>
          )}
        </div>
      </main>

      {/* SUPERADMIN PORTAL FOOTER */}
      <footer className="app-footer">
        <div className="container" style={{ padding: '0 1rem' }}>
          Campus Election Superadmin Portal • Isolated Port 5174 • Master Node Database Operations
        </div>
      </footer>
    </div>
  );
}
