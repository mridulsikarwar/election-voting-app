import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, AlertCircle, Vote, BarChart3, ShieldCheck, ArrowRight, ArrowLeft, LogOut, Mail, Building2 } from 'lucide-react';

export default function VoterPortal() {
  const [clubs, setClubs] = useState([]);
  const [totalVotesCast, setTotalVotesCast] = useState(0);
  const [selectedClubId, setSelectedClubId] = useState(null);
  
  // Wizard state: 
  // 1 = Student Identification (Gmail Only)
  // 2 = Select Election Club
  // 3 = Candidate Ballot
  // 4 = Digital Receipt
  const [currentStep, setCurrentStep] = useState(1);
  
  // Authenticated Student Profile
  const [googleUser, setGoogleUser] = useState(null); // { email, name, picture, student_id, voted_club_ids }
  const [voterEmail, setVoterEmail] = useState('');

  // Candidate selection
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [receiptData, setReceiptData] = useState(null);

  // Google Client ID with safe storage fallback
  const [googleClientId, setGoogleClientId] = useState(() => {
    try {
      return localStorage.getItem('google_client_id') || '374708726653-rl5217itnoic8sdm0ql2952ggqpn7qtv.apps.googleusercontent.com';
    } catch {
      return '374708726653-rl5217itnoic8sdm0ql2952ggqpn7qtv.apps.googleusercontent.com';
    }
  });
  const [showConfig, setShowConfig] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [modalEmail, setModalEmail] = useState('');

  const googleBtnRef = useRef(null);

  // 1. Fetch Clubs & Live Turnout on Mount & Poll every 3 seconds
  useEffect(() => {
    fetchClubsData();
    const interval = setInterval(fetchClubsData, 3000);
    return () => clearInterval(interval);
  }, []);

  const fetchClubsData = async () => {
    try {
      const res = await fetch('/api/voter/clubs');
      const data = await res.json();
      if (data.success && data.clubs.length > 0) {
        setClubs(data.clubs);
        setTotalVotesCast(data.total_votes_cast || 0);
      }
    } catch (err) {
      console.error('Error fetching live turnout:', err);
    }
  };

  const selectedClub = clubs.find(c => c.id === selectedClubId) || null;

  // Turnout percentage benchmark
  const benchmarkCapacity = Math.max(50, totalVotesCast + 15);
  const turnoutPercent = Math.min(100, (totalVotesCast / benchmarkCapacity) * 100).toFixed(1);

  // 2. Initialize Official Google Identity Services Button
  useEffect(() => {
    if (currentStep !== 1 || googleUser) return;

    const renderGoogleButton = () => {
      if (window.google?.accounts?.id && googleBtnRef.current) {
        try {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleResponse,
            auto_select: false,
            cancel_on_tap_outside: true,
          });

          googleBtnRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleBtnRef.current, {
            theme: 'filled_blue',
            size: 'large',
            shape: 'rectangular',
            text: 'signin_with',
            logo_alignment: 'left',
            width: 280
          });
        } catch (e) {
          console.warn('Google Identity Services initialization warning:', e);
        }
      }
    };

    renderGoogleButton();
    const timer = setTimeout(renderGoogleButton, 500);
    return () => clearTimeout(timer);
  }, [currentStep, googleUser, googleClientId]);

  // Handle Response from Official Google Sign-In Popup
  const handleGoogleResponse = async (response) => {
    if (!response?.credential) {
      setErrorMsg('Google authentication was cancelled or returned no credential.');
      return;
    }
    await verifyWithBackend(response.credential);
  };

  // Verify Student Eligibility via Gmail / Email Sign In
  const handleGmailSignIn = async (emailToVerify) => {
    const targetEmail = (emailToVerify || voterEmail).trim();
    setErrorMsg('');
    setSuccessMsg('');

    if (!targetEmail) {
      setErrorMsg('Please enter your college Gmail / Email ID.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/voter/check-eligibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.detail || 'Gmail verification failed. Address not registered in student database.');
        setLoading(false);
        return;
      }

      setGoogleUser({
        email: data.email || targetEmail,
        name: data.name || (data.email || targetEmail).split('@')[0],
        picture: null,
        student_id: data.student_id,
        voted_club_ids: data.voted_club_ids || []
      });
      setVoterEmail(data.email || targetEmail);
      setSuccessMsg(`✓ Signed in & verified: ${data.name || targetEmail}`);
      setCurrentStep(2); // Proceed to Step 2: Select Election Club
    } catch (err) {
      setErrorMsg('Network error connecting to backend. Please ensure FastAPI is running on port 8000.');
    } finally {
      setLoading(false);
    }
  };

  // Verify Google ID Token with Backend
  const verifyWithBackend = async (idToken) => {
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    // For local dev: if Google OAuth is used locally without outbound network access,
    // extract email from Google's client-side JWT and use dev: prefix
    let tokenToSend = idToken;
    try {
      const parts = idToken.split('.');
      if (parts.length >= 2) {
        const pad = parts[1] + '='.repeat((4 - parts[1].length % 4) % 4);
        const payload = JSON.parse(atob(pad.replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.email && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
          tokenToSend = `dev:${payload.email}`;
        }
      }
    } catch (e) {
      // Keep original token if parsing fails
    }

    try {
      const res = await fetch('/api/voter/google-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_token: tokenToSend
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.detail || 'Google sign-in verification failed.');
        setLoading(false);
        return;
      }

      setGoogleUser({
        email: data.email,
        name: data.name,
        picture: data.picture,
        student_id: data.student_id,
        voted_club_ids: data.voted_club_ids || []
      });
      setVoterEmail(data.email);
      setSuccessMsg(`✓ Authenticated via Google: ${data.name || data.email}`);
      setCurrentStep(2); // Proceed to Step 2: Select Election Club
    } catch (err) {
      setErrorMsg('Network error communicating with backend verification server.');
    } finally {
      setLoading(false);
    }
  };

  // Select Election Club
  const handleSelectClub = (clubId) => {
    if (googleUser?.voted_club_ids?.includes(clubId)) {
      setErrorMsg('You have already cast a vote in this election club.');
      return;
    }
    setErrorMsg('');
    setSelectedClubId(clubId);
    setSelectedCandidateId(null);
    setCurrentStep(3); // Proceed to Step 3: Official Ballot
  };

  // Cast Vote
  const handleCastVote = async () => {
    const currentEmail = googleUser?.email || voterEmail;
    if (!selectedCandidateId || !selectedClubId || !currentEmail) {
      setErrorMsg('Please select a candidate before casting your vote.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/voter/cast-vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          club_id: selectedClubId,
          email: currentEmail,
          candidate_id: selectedCandidateId
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.detail || 'Failed to record vote.');
        setLoading(false);
        return;
      }

      // Vote successfully cast
      setReceiptData(data.vote_details);
      setCurrentStep(4); // Step 4: Receipt
      fetchClubsData();
    } catch (err) {
      setErrorMsg('Network error while casting vote.');
    } finally {
      setLoading(false);
    }
  };

  // Sign out / Switch Google Account
  const handleSignOut = () => {
    setGoogleUser(null);
    setVoterEmail('');
    setSelectedClubId(null);
    setSelectedCandidateId(null);
    setErrorMsg('');
    setSuccessMsg('');
    setCurrentStep(1);
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  };

  // Reset for next vote or finish
  const handleFinish = () => {
    setReceiptData(null);
    setCurrentStep(1);
    setGoogleUser(null);
    setVoterEmail('');
    setSelectedClubId(null);
    setSelectedCandidateId(null);
    setErrorMsg('');
    setSuccessMsg('');
    fetchClubsData();
  };

  return (
    <div>
      {/* LIVE VOTER TURNOUT BANNER */}
      <div className="turnout-banner">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '46px', height: '46px', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
              <BarChart3 size={24} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Live Election Turnout</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Real-time student participation meter & dynamic vote tallies.</p>
            </div>
          </div>

          <div className="turnout-metrics">
            <div className="turnout-item">
              <span className="turnout-val" style={{ color: 'var(--primary)' }}>{totalVotesCast}</span>
              <span className="turnout-lbl">Total Votes Cast</span>
            </div>
            <div style={{ width: '1px', height: '36px', background: 'var(--border-subtle)' }} />
            <div className="turnout-item">
              <span className="turnout-val" style={{ color: 'var(--success)' }}>{clubs.length}</span>
              <span className="turnout-lbl">Active Elections</span>
            </div>
          </div>
        </div>

        {/* Live Animated Turnout Progress Bar */}
        <div style={{ width: '100%', marginTop: '1.1rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Live Participation Rate</span>
            <span style={{ color: 'var(--primary)' }}>{turnoutPercent}% ({totalVotesCast} / {benchmarkCapacity} Voters)</span>
          </div>
          <div style={{ width: '100%', height: '12px', background: 'var(--bg-body)', border: '1px solid var(--border-medium)', borderRadius: '99px', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(5, turnoutPercent)}%`, height: '100%', background: 'linear-gradient(90deg, var(--primary), var(--success))', transition: 'width 0.8s cubic-bezier(0.4, 0, 0.2, 1)', borderRadius: '99px' }} />
          </div>
        </div>
      </div>

      {/* STEP WIZARD PROGRESS (4 STEPS) */}
      <div className="step-wizard">
        <div 
          className="step-wizard-progress" 
          style={{ width: currentStep === 1 ? '0%' : currentStep === 2 ? '33%' : currentStep === 3 ? '66%' : '100%' }} 
        />
        <div className={`step-item ${currentStep === 1 ? 'active' : currentStep > 1 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 1 ? '✓' : '1'}</div>
          <span className="step-label">1. Student Identification</span>
        </div>
        <div className={`step-item ${currentStep === 2 ? 'active' : currentStep > 2 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 2 ? '✓' : '2'}</div>
          <span className="step-label">2. Select Election</span>
        </div>
        <div className={`step-item ${currentStep === 3 ? 'active' : currentStep > 3 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 3 ? '✓' : '3'}</div>
          <span className="step-label">3. Official Ballot</span>
        </div>
        <div className={`step-item ${currentStep === 4 ? 'active' : ''}`}>
          <div className="step-number">4</div>
          <span className="step-label">4. Digital Receipt</span>
        </div>
      </div>

      {/* FEEDBACK ALERTS */}
      {errorMsg && (
        <div className="alert alert-error">
          <AlertCircle size={20} />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success">
          <CheckCircle2 size={20} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 1: STUDENT IDENTIFICATION ONLY (GMAIL SIGN IN) */}
      {/* ========================================================================= */}
      {currentStep === 1 && (
        <div className="clean-card">
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', border: '1px solid var(--primary-border)' }}>
              <svg width="28" height="28" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
            </div>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '0.35rem' }}>Student Identification</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '480px', margin: '0 auto' }}>
              Sign in using your college Gmail address to verify eligibility. Only students registered in the database can vote.
            </p>
          </div>

          <div className="google-auth-card" style={{ maxWidth: '540px', margin: '0 auto' }}>
            {/* Direct Gmail Input Container */}
            <div style={{ marginBottom: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="gmailInput" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Mail size={16} color="var(--primary)" /> College Gmail / Email ID *
                </label>
                <input 
                  type="text" 
                  id="gmailInput"
                  className="form-control"
                  placeholder="e.g. mridul.sikarwar.sot25@pwioi.com or student@campus.edu"
                  value={voterEmail}
                  onChange={(e) => setVoterEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && voterEmail.trim() && !loading) {
                      handleGmailSignIn(voterEmail.trim());
                    }
                  }}
                  style={{ fontSize: '1rem', padding: '0.85rem 1rem' }}
                />
              </div>

              <button 
                type="button" 
                className="btn btn-primary"
                disabled={loading || !voterEmail.trim()}
                onClick={() => {
                  if (voterEmail.trim() && !loading) {
                    handleGmailSignIn(voterEmail.trim());
                  }
                }}
                style={{ width: '100%', padding: '0.85rem', fontSize: '1rem' }}
              >
                {loading ? 'Verifying Registry...' : 'Sign In & Verify Eligibility ➔'}
              </button>
            </div>

            {/* Official Google Identity Services Popup Divider */}
            <div style={{ position: 'relative', textAlign: 'center', margin: '1.5rem 0' }}>
              <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '1px', background: 'var(--border-subtle)' }} />
              <span style={{ position: 'relative', background: '#ffffff', padding: '0 12px', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                OR SIGN IN WITH OFFICIAL GOOGLE POPUP
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0.25rem 0' }}>
              <div 
                ref={googleBtnRef} 
                style={{ minHeight: '44px', display: 'flex', justifyContent: 'center', marginBottom: '0.5rem' }} 
              />
            </div>

            {/* Quick Registered Student Accounts for demo/testing */}
            <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  💡 Pre-Registered Student Accounts in Database:
                </span>
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                  onClick={() => setShowConfig(!showConfig)}
                >
                  ⚙️ Google Client ID
                </button>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                {[
                  'mridul.sikarwar.sot25@pwioi.com',
                  'sarah@campus.edu',
                  'david@campus.edu',
                  'aria@campus.edu'
                ].map(demoEmail => (
                  <button
                    key={demoEmail}
                    type="button"
                    className="quick-email-chip"
                    onClick={() => {
                      setVoterEmail(demoEmail);
                      handleGmailSignIn(demoEmail);
                    }}
                  >
                    👤 {demoEmail}
                  </button>
                ))}
                <button
                  type="button"
                  className="quick-email-chip"
                  style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)' }}
                  onClick={() => handleGmailSignIn('unregistered_stranger@gmail.com')}
                >
                  ❌ Test Unregistered Email
                </button>
              </div>

              {showConfig && (
                <div style={{ marginTop: '1rem', padding: '1rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <label className="form-label" style={{ fontSize: '0.82rem' }}>Google OAuth 2.0 Client ID (from Google Cloud Console):</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    value={googleClientId}
                    onChange={(e) => {
                      setGoogleClientId(e.target.value);
                      try {
                        localStorage.setItem('google_client_id', e.target.value);
                      } catch (err) {
                        // ignore sandbox storage restriction
                      }
                    }}
                    placeholder="e.g. 1008719970978-xxx.apps.googleusercontent.com"
                    style={{ fontSize: '0.85rem' }}
                  />
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block', marginTop: '4px' }}>
                    Add <code>http://localhost:5173</code> to "Authorized JavaScript origins" in your Google Cloud Console OAuth 2.0 Client settings.
                  </small>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: SELECT ELECTION CLUB (AFTER STUDENT AUTHENTICATED) */}
      {/* ========================================================================= */}
      {currentStep === 2 && googleUser && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="auth-avatar" style={{ width: '42px', height: '42px', fontSize: '1rem' }}>
                {googleUser.email.charAt(0).toUpperCase()}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-main)' }}>
                  {googleUser.name} <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.85rem' }}>({googleUser.email})</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--success)', fontWeight: 600 }}>
                  ✓ Student Verified in Database
                </div>
              </div>
            </div>

            <button 
              type="button" 
              className="btn btn-secondary" 
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
              onClick={handleSignOut}
            >
              <LogOut size={15} /> Sign Out
            </button>
          </div>

          <h2 style={{ fontSize: '1.45rem', marginBottom: '0.25rem' }}>2. Select Election Club</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
            Choose the student club or society election you wish to vote in:
          </p>

          {/* Club Grid */}
          <div className="club-selector-grid">
            {clubs.map(club => {
              const alreadyVoted = googleUser.voted_club_ids?.includes(club.id);

              return (
                <div 
                  key={club.id}
                  className={`club-pill ${selectedClubId === club.id ? 'active' : ''}`}
                  style={{ opacity: alreadyVoted ? 0.65 : 1, cursor: alreadyVoted ? 'not-allowed' : 'pointer' }}
                  onClick={() => !alreadyVoted && handleSelectClub(club.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div className="club-pill-name">{club.name}</div>
                    {alreadyVoted && (
                      <span style={{ fontSize: '0.72rem', background: 'var(--warning-light)', color: 'var(--warning)', border: '1px solid var(--warning-border)', padding: '2px 6px', borderRadius: 'var(--radius-sm)', fontWeight: 700 }}>
                        Already Voted
                      </span>
                    )}
                  </div>
                  <div className="club-pill-sub">📍 {club.campus}</div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                    {club.description || 'Club governance and leadership election.'}
                  </p>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="club-turnout-chip">
                      📊 {club.votes_cast || 0} Votes Cast
                    </div>
                    <button 
                      type="button"
                      className={`btn ${alreadyVoted ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ padding: '4px 12px', fontSize: '0.82rem' }}
                      disabled={alreadyVoted}
                    >
                      {alreadyVoted ? 'Voted' : 'Vote in this Club ➔'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: OFFICIAL BALLOT (SELECT CANDIDATE) */}
      {/* ========================================================================= */}
      {currentStep === 3 && selectedClub && googleUser && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.5rem' }}>Official Ballot: {selectedClub.name}</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {selectedClub.description || 'Select one registered student candidate for this election.'}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '0.85rem', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', padding: '6px 12px', borderRadius: 'var(--radius-full)' }}>
                Voter: <strong>{googleUser.email}</strong>
              </span>
              <button 
                type="button" 
                className="btn btn-secondary"
                style={{ fontSize: '0.85rem', padding: '0.45rem 0.9rem' }}
                onClick={() => {
                  setCurrentStep(2); // Go back to Select Club
                  setSelectedCandidateId(null);
                }}
              >
                <ArrowLeft size={15} /> Change Club
              </button>
            </div>
          </div>

          {/* Candidate Grid */}
          <div className="candidate-grid">
            {selectedClub.candidates && selectedClub.candidates.length > 0 ? (
              selectedClub.candidates.map(candidate => (
                <div 
                  key={candidate.id}
                  className={`candidate-card ${selectedCandidateId === candidate.id ? 'selected' : ''}`}
                  onClick={() => setSelectedCandidateId(candidate.id)}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-light)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                        Candidate #{candidate.id.split('-').pop()}
                      </span>
                      {selectedCandidateId === candidate.id && (
                        <span style={{ color: 'var(--primary)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.85rem' }}>
                          <CheckCircle2 size={18} /> Selected
                        </span>
                      )}
                    </div>
                    <h3 style={{ fontSize: '1.2rem', marginBottom: '4px' }}>{candidate.name}</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      🏛️ Department: {candidate.department || 'General'}
                    </p>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      📍 Campus: {candidate.campus}
                    </p>
                  </div>

                  <div style={{ marginTop: '1.25rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {candidate.email}
                    </span>
                    <button 
                      type="button"
                      className={`btn ${selectedCandidateId === candidate.id ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCandidateId(candidate.id);
                      }}
                    >
                      {selectedCandidateId === candidate.id ? 'Selected' : 'Vote'}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p style={{ color: 'var(--text-muted)' }}>No candidates registered for this club yet.</p>
            )}
          </div>

          <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              {selectedCandidateId ? (
                <span style={{ fontWeight: 600, color: 'var(--primary)' }}>
                  Selected: {selectedClub.candidates.find(c => c.id === selectedCandidateId)?.name}
                </span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>No candidate selected yet.</span>
              )}
            </div>

            <button 
              type="button"
              className="btn btn-emerald"
              disabled={!selectedCandidateId || loading}
              onClick={handleCastVote}
              style={{ padding: '0.85rem 2rem', fontSize: '1.05rem' }}
            >
              {loading ? 'Recording Vote in SQLite...' : (
                <>
                  <Vote size={20} /> Cast & Save Vote
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 4: DIGITAL VOTE RECEIPT */}
      {/* ========================================================================= */}
      {currentStep === 4 && receiptData && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <div style={{ width: '56px', height: '56px', background: 'var(--success-light)', border: '1px solid var(--success-border)', borderRadius: '50%', color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                <ShieldCheck size={32} />
              </div>
              <h2 style={{ fontSize: '1.5rem', color: 'var(--text-main)' }}>Vote Recorded Successfully!</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Your ballot has been committed to the database.
              </p>
            </div>

            <div className="receipt-box">
              <div className="receipt-row">
                <span className="receipt-label">Receipt Code:</span>
                <span className="receipt-val" style={{ color: 'var(--success)', fontFamily: 'monospace' }}>
                  {receiptData.receipt_id}
                </span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Election Club:</span>
                <span className="receipt-val">{receiptData.club_name}</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Voter Gmail:</span>
                <span className="receipt-val" style={{ fontFamily: 'monospace' }}>{receiptData.voter_email}</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Selected Candidate:</span>
                <span className="receipt-val" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                  {receiptData.candidate_name}
                </span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Timestamp:</span>
                <span className="receipt-val">{receiptData.timestamp}</span>
              </div>
            </div>

            <button 
              type="button" 
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '1rem' }}
              onClick={handleFinish}
            >
              Done & Return Home
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


