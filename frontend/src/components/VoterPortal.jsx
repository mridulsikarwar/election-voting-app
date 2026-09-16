import React, { useState, useEffect, useRef } from 'react';
import { 
  CheckCircle2, 
  AlertCircle, 
  Vote, 
  BarChart3, 
  ShieldCheck, 
  ArrowRight, 
  ArrowLeft, 
  LogOut, 
  Mail, 
  Building2, 
  MapPin, 
  Check, 
  Printer, 
  Sparkles,
  Info
} from 'lucide-react';

export default function VoterPortal() {
  // Wizard steps:
  // 1 = Student Identification (Gmail / Google Login)
  // 2 = Unified Multi-Club Campus Ballot
  // 3 = Digital Receipt
  const [currentStep, setCurrentStep] = useState(1);
  
  // Authenticated Student Profile & Campus Ballot
  const [studentProfile, setStudentProfile] = useState(null); 
  const [ballotClubs, setBallotClubs] = useState([]);
  const [voterEmail, setVoterEmail] = useState('');

  // Selected candidates mapping: { [club_id]: candidate_id }
  const [selections, setSelections] = useState({});

  // Review confirmation modal
  const [showReviewModal, setShowReviewModal] = useState(false);

  // Overall system turnout metrics
  const [totalVotesCast, setTotalVotesCast] = useState(0);
  const [allClubsCount, setAllClubsCount] = useState(0);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [receiptData, setReceiptData] = useState(null);

  // Google OAuth Client ID
  const [googleClientId, setGoogleClientId] = useState(() => {
    try {
      return localStorage.getItem('google_client_id') || '374708726653-rl5217itnoic8sdm0ql2952ggqpn7qtv.apps.googleusercontent.com';
    } catch {
      return '374708726653-rl5217itnoic8sdm0ql2952ggqpn7qtv.apps.googleusercontent.com';
    }
  });
  const [showConfig, setShowConfig] = useState(false);
  const googleBtnRef = useRef(null);

  // 1. Fetch Global Turnout Metrics on mount & poll every 4s
  useEffect(() => {
    fetchGlobalMetrics();
    const interval = setInterval(fetchGlobalMetrics, 4000);
    return () => clearInterval(interval);
  }, []);

  const fetchGlobalMetrics = async () => {
    try {
      const res = await fetch('/api/voter/clubs');
      const data = await res.json();
      if (data.success) {
        setTotalVotesCast(data.total_votes_cast || 0);
        setAllClubsCount(data.clubs?.length || 0);
      }
    } catch (err) {
      console.error('Error fetching live turnout:', err);
    }
  };

  // Helper to parse JWT payload with full UTF-8 support
  const parseGoogleJwt = (token) => {
    try {
      const parts = token.split('.');
      if (parts.length >= 2) {
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
          atob(base64)
            .split('')
            .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
        return JSON.parse(jsonPayload);
      }
    } catch (e) {
      console.warn('JWT parse notice:', e);
    }
    return null;
  };

  // 2. Initialize Official Google Identity Services Button on Step 1
  useEffect(() => {
    if (currentStep !== 1 || studentProfile) return;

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
    const timer = setTimeout(renderGoogleButton, 400);
    return () => clearTimeout(timer);
  }, [currentStep, studentProfile, googleClientId]);

  // Handle Response from Official Google Sign-In Popup
  const handleGoogleResponse = async (response) => {
    if (!response?.credential) {
      setErrorMsg('Google authentication was cancelled or returned no credential.');
      return;
    }
    await verifyWithBackend(response.credential);
  };

  // Trigger Official Google Sign In Prompt
  const triggerGoogleSignIn = () => {
    if (window.google?.accounts?.id) {
      try {
        window.google.accounts.id.prompt();
      } catch (e) {
        console.warn('Google prompt warning:', e);
      }
    }
  };

  // Verify Google ID Token with Backend
  const verifyWithBackend = async (idToken) => {
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    let tokenToSend = idToken;
    const parsed = parseGoogleJwt(idToken);
    if (parsed?.email && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      tokenToSend = `dev:${parsed.email}`;
    }

    try {
      const res = await fetch('/api/voter/google-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          id_token: tokenToSend,
          auto_register: true
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.detail || 'Google account verification failed.');
        setLoading(false);
        return;
      }

      setStudentProfile(data.student);
      setBallotClubs(data.ballot_clubs || []);
      setSelections({});
      setVoterEmail(data.student.email);
      setSuccessMsg(`✓ Verified via Google: ${data.student.name} (${data.campus})`);
      setCurrentStep(2); // Proceed to Unified Campus Ballot
    } catch (err) {
      setErrorMsg('Network error communicating with authentication server.');
    } finally {
      setLoading(false);
    }
  };

  // Toggle or select candidate for a specific club
  const handleSelectCandidate = (clubId, candidateId) => {
    setSelections(prev => {
      const updated = { ...prev };
      if (updated[clubId] === candidateId) {
        delete updated[clubId]; // deselect if clicked again
      } else {
        updated[clubId] = candidateId;
      }
      return updated;
    });
  };

  // Calculate vote progress
  const votableClubs = ballotClubs.filter(c => !c.has_voted);
  const selectedCount = Object.keys(selections).length;
  const isAllSelected = votableClubs.length > 0 && selectedCount === votableClubs.length;

  // Submit all votes atomically
  const handleConfirmAndCastVotes = async () => {
    if (selectedCount === 0) {
      setErrorMsg('Please select at least one candidate before casting your ballot.');
      setShowReviewModal(false);
      return;
    }

    const votesPayload = Object.entries(selections).map(([clubId, candidateId]) => ({
      club_id: clubId,
      candidate_id: candidateId
    }));

    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/voter/cast-multi-vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: studentProfile.email || voterEmail,
          student_id: studentProfile.enrollment_id,
          votes: votesPayload
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.detail || 'Failed to submit ballot.');
        setShowReviewModal(false);
        setLoading(false);
        return;
      }

      // Success: Save receipt and show Receipt step
      setReceiptData(data.receipt);
      setShowReviewModal(false);
      setCurrentStep(3);
      fetchGlobalMetrics();
    } catch (err) {
      setErrorMsg('Network error while recording ballot transaction.');
    } finally {
      setLoading(false);
    }
  };

  // Sign out / Reset flow
  const handleSignOut = () => {
    setStudentProfile(null);
    setBallotClubs([]);
    setSelections({});
    setVoterEmail('');
    setReceiptData(null);
    setErrorMsg('');
    setSuccessMsg('');
    setShowReviewModal(false);
    setCurrentStep(1);
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  };

  // Benchmark for participation bar
  const benchmarkCapacity = Math.max(50, totalVotesCast + 10);
  const turnoutPercent = Math.min(100, (totalVotesCast / benchmarkCapacity) * 100).toFixed(1);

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
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Real-time campus election participation and verified student voting.
              </p>
            </div>
          </div>

          <div className="turnout-metrics">
            <div className="turnout-item">
              <span className="turnout-val" style={{ color: 'var(--primary)' }}>{totalVotesCast}</span>
              <span className="turnout-lbl">Total Ballots Cast</span>
            </div>
            <div style={{ width: '1px', height: '36px', background: 'var(--border-subtle)' }} />
            <div className="turnout-item">
              <span className="turnout-val" style={{ color: 'var(--success)' }}>{allClubsCount}</span>
              <span className="turnout-lbl">Campus Elections</span>
            </div>
          </div>
        </div>

        {/* Live Participation Progress */}
        <div style={{ width: '100%', marginTop: '1.1rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Live Campus Participation</span>
            <span style={{ color: 'var(--primary)' }}>{turnoutPercent}% ({totalVotesCast} / {benchmarkCapacity} Voters)</span>
          </div>
          <div style={{ width: '100%', height: '10px', background: 'var(--bg-body)', border: '1px solid var(--border-medium)', borderRadius: '99px', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(5, turnoutPercent)}%`, height: '100%', background: 'linear-gradient(90deg, var(--primary), var(--success))', transition: 'width 0.8s cubic-bezier(0.4, 0, 0.2, 1)', borderRadius: '99px' }} />
          </div>
        </div>
      </div>

      {/* STEP PROGRESS BAR */}
      <div className="step-wizard">
        <div 
          className="step-wizard-progress" 
          style={{ width: currentStep === 1 ? '0%' : currentStep === 2 ? '50%' : '100%' }} 
        />
        <div className={`step-item ${currentStep === 1 ? 'active' : currentStep > 1 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 1 ? '✓' : '1'}</div>
          <span className="step-label">1. Student Login</span>
        </div>
        <div className={`step-item ${currentStep === 2 ? 'active' : currentStep > 2 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 2 ? '✓' : '2'}</div>
          <span className="step-label">2. Multi-Club Ballot</span>
        </div>
        <div className={`step-item ${currentStep === 3 ? 'active' : ''}`}>
          <div className="step-number">3</div>
          <span className="step-label">3. Digital Receipt</span>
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
      {/* STEP 1: GOOGLE AUTHENTICATION ONLY */}
      {/* ========================================================================= */}
      {currentStep === 1 && (
        <div className="clean-card" style={{ maxWidth: '480px', margin: '2rem auto', textAlign: 'center', padding: '2.5rem 2rem' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', border: '1.5px solid var(--primary-border)' }}>
            <svg width="32" height="32" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
          </div>

          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '0.4rem' }}>Student Portal Sign In</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '2rem', lineHeight: '1.5' }}>
            Sign in securely with your Google account to access your campus election ballot.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', width: '100%' }}>
            {/* GIS Iframe Button if available */}
            <div 
              ref={googleBtnRef} 
              style={{ minHeight: '44px', display: 'flex', justifyContent: 'center', width: '100%' }} 
            />

            {/* Direct Google Sign In Button */}
            <button
              type="button"
              onClick={triggerGoogleSignIn}
              disabled={loading}
              style={{
                width: '100%',
                maxWidth: '280px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                padding: '12px 20px',
                fontSize: '0.95rem',
                fontWeight: 600,
                background: '#ffffff',
                color: '#3c4043',
                border: '1px solid #dadce0',
                borderRadius: '6px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                if (!loading) {
                  e.currentTarget.style.boxShadow = '0 2px 6px rgba(0,0,0,0.15)';
                  e.currentTarget.style.borderColor = '#c6c6c6';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
                e.currentTarget.style.borderColor = '#dadce0';
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          </div>

          <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem', display: 'flex', justifyContent: 'center' }}>
            <button 
              type="button" 
              className="btn btn-secondary"
              style={{ fontSize: '0.75rem', padding: '2px 8px', color: 'var(--text-muted)' }}
              onClick={() => setShowConfig(!showConfig)}
            >
              ⚙️ Google Client ID Settings
            </button>
          </div>

          {showConfig && (
            <div style={{ marginTop: '0.75rem', padding: '0.85rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', textAlign: 'left' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Google OAuth 2.0 Client ID:</label>
              <input 
                type="text" 
                className="form-control" 
                value={googleClientId}
                onChange={(e) => {
                  setGoogleClientId(e.target.value);
                  try { localStorage.setItem('google_client_id', e.target.value); } catch {}
                }}
                placeholder="e.g. 1008719970978-xxx.apps.googleusercontent.com"
                style={{ fontSize: '0.82rem' }}
              />
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: SEAMLESS UNIFIED MULTI-CLUB CAMPUS BALLOT */}
      {/* ========================================================================= */}
      {currentStep === 2 && studentProfile && (
        <div>
          {/* STUDENT CAMPUS IDENTIFIER HEADER */}
          <div className="clean-card" style={{ padding: '1.25rem 1.75rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div className="auth-avatar" style={{ width: '48px', height: '48px', fontSize: '1.2rem', background: 'var(--primary-light)', borderColor: 'var(--primary)', color: 'var(--primary)' }}>
                  {studentProfile.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{studentProfile.name}</h3>
                    <span style={{ fontSize: '0.78rem', padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                      ID: {studentProfile.enrollment_id}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
                    <span>📧 {studentProfile.email}</span>
                    <span>•</span>
                    <span>🎓 {studentProfile.department || 'Academic Division'}</span>
                  </div>
                </div>
              </div>

              {/* Campus Restriction Badge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ background: 'var(--primary-light)', border: '1.5px solid var(--primary-border)', borderRadius: 'var(--radius-md)', padding: '6px 14px', textAlign: 'right' }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--primary)', fontWeight: 700 }}>
                    Assigned Campus Ballot
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MapPin size={16} color="var(--primary)" /> {studentProfile.campus}
                  </div>
                </div>

                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}
                  onClick={handleSignOut}
                >
                  <LogOut size={15} /> Sign Out
                </button>
              </div>
            </div>
          </div>

          {/* BALLOT INSTRUCTION */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.45rem' }}>Official Campus Ballot</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Select your preferred candidate for each election club below. You can submit all your club selections in one seamless click!
              </p>
            </div>

            {/* Selection Progress Badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', padding: '6px 14px', borderRadius: 'var(--radius-full)', fontWeight: 700, fontSize: '0.9rem' }}>
              <span style={{ color: isAllSelected ? 'var(--success)' : 'var(--primary)' }}>
                {selectedCount} of {votableClubs.length} Clubs Selected
              </span>
              {isAllSelected && <CheckCircle2 size={18} color="var(--success)" />}
            </div>
          </div>

          {/* ALL CAMPUS CLUBS IN ONE VIEW */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '5rem' }}>
            {ballotClubs.length > 0 ? (
              ballotClubs.map((club, idx) => {
                const alreadyVoted = club.has_voted;
                const chosenCandId = selections[club.id];

                return (
                  <div 
                    key={club.id} 
                    className="clean-card"
                    style={{ 
                      margin: 0,
                      borderLeft: alreadyVoted 
                        ? '6px solid var(--border-medium)' 
                        : chosenCandId 
                          ? '6px solid var(--primary)' 
                          : '6px solid var(--border-subtle)',
                      background: alreadyVoted ? 'var(--bg-surface-subtle)' : '#ffffff'
                    }}
                  >
                    {/* Club Title & Status Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800, background: 'var(--primary-light)', color: 'var(--primary)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                            Club #{idx + 1}
                          </span>
                          <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>{club.name}</h3>
                        </div>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>
                          {club.description || 'Campus student club election.'}
                        </p>
                      </div>

                      <div>
                        {alreadyVoted ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', color: 'var(--text-muted)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
                            <CheckCircle2 size={16} /> Ballot Already Cast
                          </span>
                        ) : chosenCandId ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', color: 'var(--primary)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 700 }}>
                            <Check size={16} /> Candidate Selected
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--warning-light)', border: '1px solid var(--warning-border)', color: 'var(--warning)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.8rem', fontWeight: 600 }}>
                            Selection Pending
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Candidate Cards Grid */}
                    {alreadyVoted ? (
                      <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px dashed var(--border-medium)' }}>
                        🔒 You have already cast your vote in <strong>{club.name}</strong>. Multiple voting in the same club is restricted.
                      </div>
                    ) : (
                      <div className="candidate-grid" style={{ margin: 0 }}>
                        {club.candidates && club.candidates.length > 0 ? (
                          club.candidates.map(candidate => {
                            const isSelected = chosenCandId === candidate.id;

                            return (
                              <div 
                                key={candidate.id}
                                className={`candidate-card ${isSelected ? 'selected' : ''}`}
                                onClick={() => handleSelectCandidate(club.id, candidate.id)}
                                style={{ minHeight: '130px', cursor: 'pointer' }}
                              >
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                      ID: {candidate.student_id}
                                    </span>
                                    <div style={{ 
                                      width: '20px', 
                                      height: '20px', 
                                      borderRadius: '50%', 
                                      border: isSelected ? '6px solid var(--primary)' : '2px solid var(--border-medium)',
                                      background: '#ffffff',
                                      transition: 'var(--transition)'
                                    }} />
                                  </div>

                                  <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '2px', color: isSelected ? 'var(--primary)' : 'var(--text-main)' }}>
                                    {candidate.name}
                                  </h4>
                                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                                    🏛️ {candidate.department || 'General'}
                                  </p>
                                </div>

                                <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    {candidate.email}
                                  </span>
                                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: isSelected ? 'var(--primary)' : 'var(--text-muted)' }}>
                                    {isSelected ? '✓ Choice' : 'Click to Pick'}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No candidates running for this club election yet.</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="clean-card" style={{ textAlign: 'center', padding: '3rem' }}>
                <p style={{ color: 'var(--text-muted)' }}>No active election clubs found for {studentProfile.campus}.</p>
              </div>
            )}
          </div>

          {/* FLOATING ACTION BAR FOR SEAMLESS SUBMIT */}
          {votableClubs.length > 0 && (
            <div style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              background: '#ffffff',
              borderTop: '1px solid var(--border-medium)',
              padding: '1rem 1.5rem',
              boxShadow: 'var(--shadow-float)',
              zIndex: 90
            }}>
              <div className="container" style={{ padding: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Vote size={20} color="var(--primary)" />
                    <span>Ballot Status: <strong>{selectedCount} of {votableClubs.length}</strong> clubs selected</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Campus: <strong>{studentProfile.campus}</strong> • All votes will be recorded together atomically.
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button 
                    type="button" 
                    className="btn btn-secondary"
                    onClick={() => setSelections({})}
                    disabled={selectedCount === 0 || loading}
                    style={{ fontSize: '0.9rem' }}
                  >
                    Clear Choices
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-emerald"
                    disabled={selectedCount === 0 || loading}
                    onClick={() => setShowReviewModal(true)}
                    style={{ fontSize: '1rem', padding: '0.75rem 1.8rem' }}
                  >
                    <Vote size={18} /> Review & Cast All Votes ({selectedCount}) ➔
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* REVIEW & CONFIRMATION MODAL */}
          {showReviewModal && (
            <div className="modal-overlay">
              <div className="modal-card" style={{ maxWidth: '580px' }}>
                <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                  <div style={{ width: '52px', height: '52px', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', borderRadius: '50%', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                    <Vote size={26} />
                  </div>
                  <h3 style={{ fontSize: '1.4rem' }}>Confirm Your Campus Ballot</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    Please review your selections before committing them to the official database.
                  </p>
                </div>

                <div style={{ background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem', border: '1px solid var(--border-subtle)', marginBottom: '1.25rem' }}>
                  <div style={{ fontSize: '0.85rem', marginBottom: '8px', color: 'var(--text-secondary)' }}>
                    <strong>Voter:</strong> {studentProfile.name} ({studentProfile.email}) • 📍 <strong>{studentProfile.campus}</strong>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                    {Object.entries(selections).map(([clubId, candId]) => {
                      const club = ballotClubs.find(c => c.id === clubId);
                      const cand = club?.candidates.find(c => c.id === candId);

                      return (
                        <div key={clubId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{club?.name}</div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Dept: {cand?.department}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ color: 'var(--primary)', fontWeight: 800, fontSize: '0.95rem' }}>
                              {cand?.name}
                            </span>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{cand?.student_id}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    onClick={() => setShowReviewModal(false)}
                    disabled={loading}
                  >
                    Back to Edit
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-emerald"
                    onClick={handleConfirmAndCastVotes}
                    disabled={loading}
                    style={{ padding: '0.75rem 1.6rem' }}
                  >
                    {loading ? 'Committing Votes...' : '✓ Confirm & Cast All Votes'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: UNIFIED DIGITAL VOTE RECEIPT */}
      {/* ========================================================================= */}
      {currentStep === 3 && receiptData && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <div style={{ width: '56px', height: '56px', background: 'var(--success-light)', border: '1px solid var(--success-border)', borderRadius: '50%', color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                <ShieldCheck size={32} />
              </div>
              <h2 style={{ fontSize: '1.5rem', color: 'var(--text-main)' }}>Official Voting Receipt</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Your selections have been securely committed to SQLite for <strong>{receiptData.student_campus}</strong>.
              </p>
            </div>

            <div className="receipt-box" id="printReceiptArea">
              <div className="receipt-row">
                <span className="receipt-label">Master Batch ID:</span>
                <span className="receipt-val" style={{ color: 'var(--success)', fontFamily: 'monospace', fontWeight: 800 }}>
                  {receiptData.master_receipt_id}
                </span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Student Name / ID:</span>
                <span className="receipt-val">{receiptData.student_name} ({receiptData.student_id})</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Campus Location:</span>
                <span className="receipt-val" style={{ color: 'var(--primary)', fontWeight: 700 }}>📍 {receiptData.student_campus}</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Voter Email:</span>
                <span className="receipt-val" style={{ fontFamily: 'monospace' }}>{receiptData.student_email}</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Timestamp:</span>
                <span className="receipt-val">{receiptData.timestamp}</span>
              </div>

              {/* Individual Club Ballots Breakdown */}
              <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-medium)' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '8px', color: 'var(--text-secondary)' }}>
                  🗳️ Recorded Club Ballots ({receiptData.ballots?.length || 0}):
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {receiptData.ballots && receiptData.ballots.map(ballot => (
                    <div key={ballot.vote_id} style={{ padding: '8px 10px', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{ballot.club_name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>Code: {ballot.vote_id}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                          {ballot.candidate_name}
                        </span>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ballot.candidate_department}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '1.25rem' }}>
              <button 
                type="button" 
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => window.print()}
              >
                <Printer size={16} /> Print Receipt
              </button>
              <button 
                type="button" 
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={handleSignOut}
              >
                Done & Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



