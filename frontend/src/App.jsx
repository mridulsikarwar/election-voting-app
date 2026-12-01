import React, { useState, useEffect } from 'react';
import { Vote, Shield, CheckCircle2, UserCheck, LogOut, GraduationCap, School } from 'lucide-react';
import UnifiedAuthContainer from './components/auth/UnifiedAuthContainer';
import VoterPortal from './components/VoterPortal';
import AdminPortal from './components/AdminPortal';

export default function App() {
  // Authentication state: 'unauthenticated' | 'student' | 'teacher'
  const [adminUser, setAdminUser] = useState(() => {
    try {
      const raw = sessionStorage.getItem('adminToken');
      const authToken = sessionStorage.getItem('adminAuthToken');
      if (!raw || raw === 'undefined' || raw === 'null' || !authToken) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch {
      sessionStorage.removeItem('adminToken');
      sessionStorage.removeItem('adminAuthToken');
      return null;
    }
  });

  const [studentData, setStudentData] = useState(() => {
    try {
      const raw = sessionStorage.getItem('studentData');
      const authToken = sessionStorage.getItem('voterAuthToken');
      if (!raw || raw === 'undefined' || raw === 'null' || !authToken) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch {
      sessionStorage.removeItem('studentData');
      sessionStorage.removeItem('voterAuthToken');
      return null;
    }
  });

  const [authMode, setAuthMode] = useState(() => {
    try {
      const adminRaw = sessionStorage.getItem('adminToken');
      const adminAuth = sessionStorage.getItem('adminAuthToken');
      if (adminRaw && adminRaw !== 'undefined' && adminRaw !== 'null' && adminAuth) {
        const parsed = JSON.parse(adminRaw);
        if (parsed && typeof parsed === 'object') return 'teacher';
      }
      const studentRaw = sessionStorage.getItem('studentData');
      const voterAuth = sessionStorage.getItem('voterAuthToken');
      if (studentRaw && studentRaw !== 'undefined' && studentRaw !== 'null' && voterAuth) {
        const parsed = JSON.parse(studentRaw);
        if (parsed && typeof parsed === 'object') return 'student';
      }
      return 'unauthenticated';
    } catch {
      sessionStorage.removeItem('adminToken');
      sessionStorage.removeItem('adminAuthToken');
      sessionStorage.removeItem('studentData');
      sessionStorage.removeItem('voterAuthToken');
      return 'unauthenticated';
    }
  });

  const [authNotice, setAuthNotice] = useState('');

  // Handler for student login success via Google SSO
  const handleStudentLoginSuccess = (payload) => {
    sessionStorage.setItem('studentData', JSON.stringify(payload));
    setAuthNotice('');
    setStudentData(payload);
    setAuthMode('student');
  };

  // Handler for teacher/admin login success
  const handleAdminLoginSuccess = (admin) => {
    sessionStorage.setItem('adminToken', JSON.stringify(admin));
    setAuthNotice('');
    setAdminUser(admin);
    setAuthMode('teacher');
  };

  // Sign out / return to unified auth container
  const handleSignOut = (reason = '') => {
    const notice = typeof reason === 'string' ? reason : '';
    sessionStorage.removeItem('adminToken');
    sessionStorage.removeItem('adminAuthToken');
    sessionStorage.removeItem('studentData');
    sessionStorage.removeItem('voterAuthToken');
    setStudentData(null);
    setAdminUser(null);
    setAuthNotice(notice);
    setAuthMode('unauthenticated');
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  };

  return (
    <div className="app-page-layout" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-body)' }}>
      {/* PERSISTENT STABLE APP HEADER */}
      <header className="app-header">
        <div className="container header-flex">
          <div className="brand" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }} onClick={() => { if (authMode === 'unauthenticated') handleSignOut(); }}>
            <img 
              src="/pw-logo.png" 
              alt="PW Logo" 
              style={{ width: '36px', height: '36px', objectFit: 'contain', borderRadius: '50%', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }} 
            />
            <div>
              <h1 className="brand-title">Campus Digital Voting System</h1>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <span className="turnout-pulse">
              <span className="pulse-dot" />
              Live System Active
            </span>

            {/* If authenticated, show user chip & Exit / Log Out button */}
            {authMode === 'student' && studentData?.student && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  fontSize: '0.85rem', 
                  fontWeight: 600, 
                  background: 'var(--primary-light)', 
                  color: 'var(--primary)', 
                  border: '1px solid var(--primary-border)', 
                  padding: '6px 12px', 
                  borderRadius: 'var(--radius-full)' 
                }}>
                  <GraduationCap size={15} />
                  {studentData.student.name} ({studentData.campus || studentData.student.campus})
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSignOut}
                  style={{ fontSize: '0.82rem', padding: '6px 12px' }}
                  title="Sign out of student account"
                >
                  <LogOut size={14} /> Sign Out
                </button>
              </div>
            )}

            {authMode === 'teacher' && adminUser && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  fontSize: '0.85rem', 
                  fontWeight: 600, 
                  background: 'var(--primary-light)', 
                  color: 'var(--primary)', 
                  border: '1px solid var(--primary-border)', 
                  padding: '6px 12px', 
                  borderRadius: 'var(--radius-full)' 
                }}>
                  <School size={15} />
                  {adminUser.full_name || adminUser.name || 'Officer'} ({adminUser.role || 'Admin'})
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSignOut}
                  style={{ fontSize: '0.82rem', padding: '6px 12px' }}
                  title="Log out of election console"
                >
                  <LogOut size={14} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* INDEPENDENTLY SCROLLABLE INNER CONTAINER */}
      <main className="app-main-content">
        <div className="app-content-inner">
          {authMode === 'unauthenticated' && (
            <UnifiedAuthContainer
              onStudentLoginSuccess={handleStudentLoginSuccess}
              onAdminLoginSuccess={handleAdminLoginSuccess}
              initialError={authNotice}
            />
          )}

          {authMode === 'student' && studentData && (
            <VoterPortal
              initialStudentProfile={studentData.student}
              initialBallotClubs={studentData.ballotClubs}
              initialIsVotingActive={studentData.isVotingActive}
              onSignOut={handleSignOut}
            />
          )}

          {authMode === 'teacher' && (
            <AdminPortal
              adminUser={adminUser}
              onLogout={handleSignOut}
            />
          )}
        </div>
      </main>

      {/* PERSISTENT NON-SCROLLABLE FOOTER */}
      <footer className="app-footer">
        <div className="container" style={{ padding: '0 1.25rem' }}>
          Secure Multi-Club Campus Election Platform • Verified Google Single Sign-On & Immutable Ballot Auditing
        </div>
      </footer>
    </div>
  );
}
