import React, { useState, useEffect, useRef } from 'react';
import { voterApi } from '../api/voterApi';
import { parseGoogleJwt } from '../utils/jwtHelper';
import TurnoutBanner from './voter/TurnoutBanner';
import StepWizard from './voter/StepWizard';
import StudentLoginStep from './voter/StudentLoginStep';
import StudentProfileHeader from './voter/StudentProfileHeader';
import ClubBallotCard from './voter/ClubBallotCard';
import FloatingVoteBar from './voter/FloatingVoteBar';
import VoteReviewModal from './voter/VoteReviewModal';
import VoteReceiptStep from './voter/VoteReceiptStep';
import CandidateDetailsModal from './voter/CandidateDetailsModal';
import AlertBanner from './common/AlertBanner';

export default function VoterPortal({ 
  initialStudentProfile = null, 
  initialBallotClubs = [],
  initialIsVotingActive = true,
  onSignOut: onParentSignOut = null
}) {
  // Wizard steps: 1 = Login, 2 = Campus Ballot, 3 = Receipt
  const [currentStep, setCurrentStep] = useState(initialStudentProfile ? 2 : 1);
  
  // Authenticated Student Profile & Campus Ballot
  const [studentProfile, setStudentProfile] = useState(initialStudentProfile); 
  const [ballotClubs, setBallotClubs] = useState(initialBallotClubs);
  const [voterEmail, setVoterEmail] = useState(initialStudentProfile?.email || '');
  const [isVotingActive, setIsVotingActive] = useState(initialIsVotingActive);

  // Selected candidates mapping: { [club_id]: candidate_id }
  const [selections, setSelections] = useState({});

  // Review confirmation modal
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const isSubmittingRef = useRef(false);

  // Active candidate for manifesto & details view
  const [activeDetailCandidate, setActiveDetailCandidate] = useState(null);

  // Overall system turnout metrics
  const [totalVotesCast, setTotalVotesCast] = useState(0);
  const [allClubsCount, setAllClubsCount] = useState(0);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [receiptData, setReceiptData] = useState(null);

  // Google OAuth Client ID (loaded from environment variable or localStorage)
  const [googleClientId, setGoogleClientId] = useState(() => {
    try {
      return (
        import.meta.env.VITE_GOOGLE_CLIENT_ID ||
        localStorage.getItem('google_client_id') ||
        ''
      );
    } catch {
      return import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
    }
  });
  const googleBtnRef = useRef(null);

  // Fetch Global Turnout Metrics on mount & poll every 15s when tab is visible
  useEffect(() => {
    fetchGlobalMetrics();
    const interval = setInterval(() => {
      if (!document.hidden && !isSubmittingRef.current) {
        fetchGlobalMetrics();
      }
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const refreshCampusBallot = async () => {
    if (!studentProfile) return null;
    try {
      const identifier = studentProfile.email || studentProfile.enrollment_id;
      const data = await voterApi.getCampusBallot(identifier);
      if (data && typeof data.is_voting_active !== 'undefined') {
        setIsVotingActive(data.is_voting_active !== false && data.is_voting_active !== 0);
      }
      if (data && data.ballot_clubs) {
        setBallotClubs(data.ballot_clubs);
        // Remove any local selections for offices already recorded on the server
        setSelections(prev => {
          const next = { ...prev };
          let changed = false;
          for (const club of data.ballot_clubs) {
            if (club.has_voted_president && next[`${club.id}__President`]) {
              delete next[`${club.id}__President`];
              changed = true;
            }
            if (club.has_voted_vice_president && next[`${club.id}__Vice President`]) {
              delete next[`${club.id}__Vice President`];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      return data;
    } catch {
      return null;
    }
  };

  // Real-time polling of campus ballot status (Start/Stop voting sync every 15s)
  useEffect(() => {
    if (currentStep !== 2 || !studentProfile) return;

    refreshCampusBallot();
    const interval = setInterval(() => {
      if (!document.hidden && !isSubmittingRef.current) {
        refreshCampusBallot();
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [currentStep, studentProfile]);

  const fetchGlobalMetrics = async () => {
    try {
      const data = await voterApi.getClubs();
      if (data.success) {
        setTotalVotesCast(data.total_votes_cast || 0);
        setAllClubsCount(data.clubs?.length || 0);
      }
    } catch (err) {
      console.error('Error fetching live turnout:', err);
    }
  };

  // Initialize Official Google Identity Services Button on Step 1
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
      const data = await voterApi.googleLogin(tokenToSend);
      if (!data.success) {
        setErrorMsg(data.detail || 'Google account verification failed.');
        setLoading(false);
        return;
      }

      setStudentProfile(data.student);
      setBallotClubs(data.ballot_clubs || []);
      setIsVotingActive(data.is_voting_active !== false && data.is_voting_active !== 0);
      setSelections({});
      setVoterEmail(data.student.email);
      setSuccessMsg(`✓ Verified via Google: ${data.student.name} (${data.campus})`);
      setCurrentStep(2);
    } catch (err) {
      setErrorMsg(err.message || 'Network error communicating with authentication server.');
    } finally {
      setLoading(false);
    }
  };

  // Toggle or select candidate for a specific club and office (President / Vice President)
  const handleSelectCandidate = (clubId, position = 'President', candidateId) => {
    if (!isVotingActive) {
      setErrorMsg(`Voting is currently stopped for ${studentProfile?.campus || 'your campus'}. Selections are disabled.`);
      return;
    }
    const key = `${clubId}__${position}`;
    setSelections(prev => {
      const updated = { ...prev };
      if (updated[key] === candidateId) {
        delete updated[key];
      } else {
        updated[key] = candidateId;
      }
      return updated;
    });
  };

  // Calculate vote progress across distinct offices (President & Vice President)
  let totalAvailableOffices = 0;
  ballotClubs.forEach(club => {
    const presCands = club.president_candidates || (club.candidates || []).filter(c => (c.position || 'President') === 'President');
    const vpCands = club.vice_president_candidates || (club.candidates || []).filter(c => c.position === 'Vice President');
    if (presCands.length > 0 && !club.has_voted_president) {
      totalAvailableOffices += 1;
    }
    if (vpCands.length > 0 && !club.has_voted_vice_president) {
      totalAvailableOffices += 1;
    }
  });

  const selectedCount = Object.keys(selections).length;
  const isAllSelected = totalAvailableOffices > 0 && selectedCount === totalAvailableOffices;

  // Submit all votes atomically
  const handleConfirmAndCastVotes = async () => {
    if (isSubmittingRef.current || loading) return;

    if (!isVotingActive) {
      setErrorMsg(`Voting is currently stopped for ${studentProfile?.campus || 'your campus'}. Submission is disabled.`);
      setShowReviewModal(false);
      return;
    }

    if (selectedCount === 0) {
      setErrorMsg('Please select at least one candidate before casting your ballot.');
      setShowReviewModal(false);
      return;
    }

    const votesPayload = Object.entries(selections).map(([key, candidateId]) => {
      const [clubId, position] = key.split('__');
      return {
        club_id: clubId,
        candidate_id: candidateId,
        position: position || 'President'
      };
    });

    isSubmittingRef.current = true;
    setLoading(true);
    setErrorMsg('');
    setReviewError('');
    try {
      const data = await voterApi.castMultiVote({
        email: studentProfile.email || voterEmail,
        student_id: studentProfile.enrollment_id,
        votes: votesPayload
      });

      if (!data.success) {
        const msg = data.detail || 'Failed to submit ballot.';
        setReviewError(msg);
        setErrorMsg(msg);
        return;
      }

      setSelections({});
      setReceiptData(data.receipt);
      setShowReviewModal(false);
      setReviewError('');
      setCurrentStep(3);
      fetchGlobalMetrics();
    } catch (err) {
      const errMsg = err.message || 'Network error while recording ballot transaction.';
      const isDuplicate = err.status === 409 || errMsg.includes('DUPLICATE_VOTE');
      if (isDuplicate) {
        await refreshCampusBallot();
        setShowReviewModal(false);
        setReviewError('');
        setSuccessMsg('✓ Your vote has already been recorded for this ballot.');
      } else {
        setReviewError(errMsg);
        setErrorMsg(errMsg);
      }
    } finally {
      isSubmittingRef.current = false;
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
    if (onParentSignOut) {
      onParentSignOut();
    }
  };

  return (
    <div>
      {/* LIVE TURNOUT BANNER */}
      <TurnoutBanner totalVotesCast={totalVotesCast} allClubsCount={allClubsCount} />

      {/* STEP PROGRESS WIZARD */}
      <StepWizard currentStep={currentStep} />

      {/* FEEDBACK ALERTS */}
      <AlertBanner type="error" message={errorMsg} />
      <AlertBanner type="success" message={successMsg} />

      {/* STEP 1: GOOGLE AUTHENTICATION */}
      {currentStep === 1 && (
        <StudentLoginStep
          loading={loading}
          googleClientId={googleClientId}
          setGoogleClientId={setGoogleClientId}
          onTriggerGoogleSignIn={triggerGoogleSignIn}
          googleBtnRef={googleBtnRef}
        />
      )}

      {/* STEP 2: MULTI-CLUB CAMPUS BALLOT */}
      {currentStep === 2 && studentProfile && (
        <div>
          <StudentProfileHeader 
            studentProfile={studentProfile} 
            onSignOut={handleSignOut} 
          />

          {/* Ballot Header & Instruction */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.45rem' }}>Official Campus Ballot</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Select your preferred candidate for each election club below. You can submit all your club selections in one seamless click!
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', padding: '6px 14px', borderRadius: 'var(--radius-full)', fontWeight: 700, fontSize: '0.9rem' }}>
              <span style={{ color: isAllSelected ? 'var(--success)' : 'var(--primary)' }}>
                {selectedCount} of {totalAvailableOffices} Office Ballots Selected
              </span>
            </div>
          </div>

          {/* All Campus Clubs in View */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '5rem' }}>
            {ballotClubs.length > 0 ? (
              ballotClubs.map((club, idx) => (
                <ClubBallotCard
                  key={club.id}
                  club={club}
                  index={idx}
                  selectedPresidentId={selections[`${club.id}__President`]}
                  selectedVicePresidentId={selections[`${club.id}__Vice President`]}
                  onSelectCandidate={handleSelectCandidate}
                  onViewDetails={setActiveDetailCandidate}
                  isVotingActive={isVotingActive}
                />
              ))
            ) : (
              <div className="clean-card" style={{ textAlign: 'center', padding: '3rem' }}>
                <p style={{ color: 'var(--text-muted)' }}>No active election clubs found for {studentProfile.campus}.</p>
              </div>
            )}
          </div>

          {/* Floating Action Bar */}
          <FloatingVoteBar
            studentProfile={studentProfile}
            selectedCount={selectedCount}
            totalVotableClubs={totalAvailableOffices}
            loading={loading}
            isVotingActive={isVotingActive}
            onClear={() => setSelections({})}
            onReview={() => { setReviewError(''); setShowReviewModal(true); }}
          />

          {/* Candidate Profile & Manifesto Details Modal */}
          <CandidateDetailsModal
            candidate={activeDetailCandidate}
            isOpen={Boolean(activeDetailCandidate)}
            onClose={() => setActiveDetailCandidate(null)}
            isSelected={Boolean(activeDetailCandidate && selections[`${activeDetailCandidate.club_id}__${activeDetailCandidate.position || 'President'}`] === activeDetailCandidate.id)}
            onSelectCandidate={(cand) => handleSelectCandidate(cand.club_id, cand.position || 'President', cand.id)}
            isVotingActive={isVotingActive}
          />

          {/* Review Modal */}
          <VoteReviewModal
            isOpen={showReviewModal}
            studentProfile={studentProfile}
            ballotClubs={ballotClubs}
            selections={selections}
            loading={loading}
            errorMsg={reviewError}
            onClose={() => { setReviewError(''); setShowReviewModal(false); }}
            onConfirm={handleConfirmAndCastVotes}
          />
        </div>
      )}

      {/* STEP 3: DIGITAL RECEIPT */}
      {currentStep === 3 && receiptData && (
        <VoteReceiptStep receiptData={receiptData} onSignOut={handleSignOut} />
      )}
    </div>
  );
}
