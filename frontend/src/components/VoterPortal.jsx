import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Vote, BarChart3, UserCheck, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';

export default function VoterPortal() {
  const [clubs, setClubs] = useState([]);
  const [totalVotesCast, setTotalVotesCast] = useState(0);
  const [selectedClubId, setSelectedClubId] = useState(null);
  
  // Wizard state: 1 = Verification, 2 = Candidate Selection, 3 = Completed
  const [currentStep, setCurrentStep] = useState(1);
  
  // Voter identification
  const [enrollmentId, setEnrollmentId] = useState('');
  const [voterName, setVoterName] = useState('');
  const [voterEmail, setVoterEmail] = useState('');
  const [verifiedStudent, setVerifiedStudent] = useState(null);

  // Candidate selection
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [receiptData, setReceiptData] = useState(null);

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
        if (!selectedClubId) {
          setSelectedClubId(data.clubs[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching live turnout:', err);
    }
  };

  const selectedClub = clubs.find(c => c.id === selectedClubId) || clubs[0] || null;

  // Turnout percentage benchmark
  const benchmarkCapacity = Math.max(50, totalVotesCast + 15);
  const turnoutPercent = Math.min(100, (totalVotesCast / benchmarkCapacity) * 100).toFixed(1);

  // Verify Student Eligibility
  const handleVerifyStudent = async (e) => {
    e?.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedClubId) {
      setErrorMsg('Please select an election club.');
      return;
    }
    if (!enrollmentId.trim()) {
      setErrorMsg('Please enter your Student Enrollment ID.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/voter/check-eligibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          club_id: selectedClubId,
          student_id: enrollmentId.trim(),
          name: voterName.trim(),
          email: voterEmail.trim()
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.detail || 'Verification failed.');
        setLoading(false);
        return;
      }

      setVerifiedStudent(data.student);
      if (data.student.name && !voterName) setVoterName(data.student.name);
      if (data.student.email && !voterEmail) setVoterEmail(data.student.email);
      setSuccessMsg(`Student verified: ${data.student.name} (${data.student.enrollment_id})`);
      setCurrentStep(2);
    } catch (err) {
      setErrorMsg('Network error verifying student eligibility.');
    } finally {
      setLoading(false);
    }
  };

  // Cast Vote
  const handleCastVote = async () => {
    if (!selectedCandidateId || !selectedClubId || !enrollmentId) {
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
          student_id: enrollmentId.trim(),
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
      setCurrentStep(3);
      fetchClubsData();
    } catch (err) {
      setErrorMsg('Network error while casting vote.');
    } finally {
      setLoading(false);
    }
  };

  // Reset for next vote or finish
  const handleFinish = () => {
    setReceiptData(null);
    setCurrentStep(1);
    setEnrollmentId('');
    setVoterName('');
    setVoterEmail('');
    setVerifiedStudent(null);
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

      {/* STEP WIZARD PROGRESS */}
      <div className="step-wizard">
        <div 
          className="step-wizard-progress" 
          style={{ width: currentStep === 1 ? '0%' : currentStep === 2 ? '50%' : '100%' }} 
        />
        <div className={`step-item ${currentStep === 1 ? 'active' : currentStep > 1 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 1 ? '✓' : '1'}</div>
          <span className="step-label">1. Student Identification</span>
        </div>
        <div className={`step-item ${currentStep === 2 ? 'active' : currentStep > 2 ? 'completed' : ''}`}>
          <div className="step-number">{currentStep > 2 ? '✓' : '2'}</div>
          <span className="step-label">2. Select Candidate</span>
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

      {/* STEP 1: ELECTION & STUDENT IDENTIFICATION */}
      {currentStep === 1 && (
        <div className="clean-card">
          <h2 style={{ fontSize: '1.45rem', marginBottom: '0.25rem' }}>1. Select Election Club</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
            Choose the student club or society election you wish to vote in:
          </p>

          {/* Club Pills */}
          <div className="club-selector-grid">
            {clubs.map(club => (
              <div 
                key={club.id}
                className={`club-pill ${selectedClubId === club.id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedClubId(club.id);
                  setErrorMsg('');
                }}
              >
                <div className="club-pill-name">{club.name}</div>
                <div className="club-pill-sub">📍 {club.campus}</div>
                <div className="club-turnout-chip">
                  📊 {club.votes_cast || 0} Votes Cast
                </div>
              </div>
            ))}
          </div>

          <h3 style={{ fontSize: '1.25rem', marginTop: '2rem', marginBottom: '0.35rem' }}>
            2. Enter Student Credentials
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
            Please provide your registered Student Enrollment ID and Name to verify eligibility.
          </p>

          <form onSubmit={handleVerifyStudent}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="enrollmentId">
                  Student Enrollment ID *
                </label>
                <input 
                  type="text" 
                  id="enrollmentId"
                  className="form-control"
                  placeholder="e.g. 0801CS211045"
                  value={enrollmentId}
                  onChange={(e) => setEnrollmentId(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="voterName">
                  Full Legal Name
                </label>
                <input 
                  type="text" 
                  id="voterName"
                  className="form-control"
                  placeholder="e.g. Mridul Sikarwar"
                  value={voterName}
                  onChange={(e) => setVoterName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="voterEmail">
                  Campus Email / Gmail ID
                </label>
                <input 
                  type="email" 
                  id="voterEmail"
                  className="form-control"
                  placeholder="e.g. mridul@campus.edu"
                  value={voterEmail}
                  onChange={(e) => setVoterEmail(e.target.value)}
                />
              </div>
            </div>

            <div style={{ marginTop: '1.5rem', textAlign: 'right' }}>
              <button 
                type="submit" 
                className="btn btn-primary"
                disabled={loading || !enrollmentId.trim()}
              >
                {loading ? 'Verifying Registry...' : (
                  <>
                    Verify & Proceed to Ballot <ArrowRight size={18} />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STEP 2: CANDIDATE BALLOT */}
      {currentStep === 2 && selectedClub && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.5rem' }}>Official Ballot: {selectedClub.name}</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {selectedClub.description || 'Select one registered student candidate for this election.'}
              </p>
            </div>
            <button 
              type="button" 
              className="btn btn-secondary"
              onClick={() => {
                setCurrentStep(1);
                setSelectedCandidateId(null);
              }}
            >
              <ArrowLeft size={16} /> Change Election / Student
            </button>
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
                        {candidate.student_id}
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

      {/* STEP 3: VOTE RECEIPT MODAL */}
      {currentStep === 3 && receiptData && (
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
                <span className="receipt-label">Student ID:</span>
                <span className="receipt-val">{receiptData.student_id}</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-label">Voter Name:</span>
                <span className="receipt-val">{receiptData.student_name}</span>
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
