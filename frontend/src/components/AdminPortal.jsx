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
  Lock,
  MapPin,
  Layers,
  FileText,
  Edit2,
  Search,
  Filter
} from 'lucide-react';

export default function AdminPortal() {
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => {
    return Boolean(sessionStorage.getItem('adminToken'));
  });

  const [adminUser, setAdminUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('adminToken')) || null;
    } catch {
      return null;
    }
  });

  // Admin Login form state
  const [loginUsername, setLoginUsername] = useState('ADM-OFFICER-01');
  const [loginPassword, setLoginPassword] = useState('admin123');
  const [loginError, setLoginError] = useState('');

  // Active Admin Sub-tab
  // 'overview' | 'campuses' | 'clubs' | 'students' | 'audit'
  const [adminTab, setAdminTab] = useState('overview');

  // Campus Filter for Dashboard
  const [selectedCampusFilter, setSelectedCampusFilter] = useState('');

  // Dashboard Data State
  const [dashboardData, setDashboardData] = useState({
    total_votes: 0,
    total_campuses: 0,
    total_students: 0,
    total_clubs: 0,
    campuses: [],
    clubs: [],
    students: [],
    voter_logs: []
  });

  const [selectedClubId, setSelectedClubId] = useState('');
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  // Search/Filter queries in sub-tabs
  const [studentSearch, setStudentSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // Modals
  const [showAddCampusModal, setShowAddCampusModal] = useState(false);
  const [showEditCampusModal, setShowEditCampusModal] = useState(false);
  const [showAddClubModal, setShowAddClubModal] = useState(false);
  const [showAddCandidateModal, setShowAddCandidateModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);

  // Form states for modals
  const [newCampusName, setNewCampusName] = useState('');
  const [newCampusCode, setNewCampusCode] = useState('');
  const [newCampusLocation, setNewCampusLocation] = useState('');
  const [newCampusDesc, setNewCampusDesc] = useState('');

  const [editCampusId, setEditCampusId] = useState('');
  const [editCampusName, setEditCampusName] = useState('');
  const [editCampusCode, setEditCampusCode] = useState('');
  const [editCampusLocation, setEditCampusLocation] = useState('');
  const [editCampusDesc, setEditCampusDesc] = useState('');
  const [editCampusActive, setEditCampusActive] = useState(1);

  const [newClubName, setNewClubName] = useState('');
  const [newClubCampus, setNewClubCampus] = useState('Bengaluru Campus');
  const [newClubDesc, setNewClubDesc] = useState('');

  const [newCandCampus, setNewCandCampus] = useState('');
  const [newCandStudentId, setNewCandStudentId] = useState('');
  const [newCandClubId, setNewCandClubId] = useState('');

  const [newStudentId, setNewStudentId] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [newStudentDept, setNewStudentDept] = useState('Computer Science');
  const [newStudentCampus, setNewStudentCampus] = useState('Bengaluru Campus');

  // Bulk Upload state
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkDefaultCampus, setBulkDefaultCampus] = useState('Bengaluru Campus');

  const openAddCandidateModal = (prefillCampus = '', prefillClubId = '') => {
    const campusList = dashboardData.all_campuses && dashboardData.all_campuses.length > 0
      ? dashboardData.all_campuses
      : dashboardData.campuses;
    const defaultCampus = prefillCampus || selectedCampusFilter || (campusList[0]?.name || 'Bengaluru Campus');
    
    setNewCandCampus(defaultCampus);
    setNewCandStudentId('');
    
    const allClubs = dashboardData.all_clubs || dashboardData.clubs || [];
    const clubsForCampus = allClubs.filter(c => c.campus.toLowerCase() === defaultCampus.toLowerCase());
    
    if (prefillClubId) {
      setNewCandClubId(prefillClubId);
    } else if (clubsForCampus.length > 0) {
      setNewCandClubId(clubsForCampus[0].id);
    } else {
      setNewCandClubId('');
    }
    setShowAddCandidateModal(true);
  };

  const openAddStudentModal = () => {
    const campusList = dashboardData.all_campuses && dashboardData.all_campuses.length > 0
      ? dashboardData.all_campuses
      : dashboardData.campuses;
    const defaultCampus = selectedCampusFilter || (campusList[0]?.name || 'Bengaluru Campus');
    setNewStudentCampus(defaultCampus);
    setShowAddStudentModal(true);
  };

  const openAddClubModal = () => {
    const campusList = dashboardData.all_campuses && dashboardData.all_campuses.length > 0
      ? dashboardData.all_campuses
      : dashboardData.campuses;
    const defaultCampus = selectedCampusFilter || (campusList[0]?.name || 'Bengaluru Campus');
    setNewClubCampus(defaultCampus);
    setShowAddClubModal(true);
  };

  const openBulkUploadModal = () => {
    const campusList = dashboardData.all_campuses && dashboardData.all_campuses.length > 0
      ? dashboardData.all_campuses
      : dashboardData.campuses;
    const defaultCampus = selectedCampusFilter || (campusList[0]?.name || 'Bengaluru Campus');
    setBulkDefaultCampus(defaultCampus);
    setShowBulkUploadModal(true);
  };


  // Fetch Dashboard Data
  const fetchDashboardData = async () => {
    try {
      const url = selectedCampusFilter 
        ? `/api/admin/dashboard-data?campus=${encodeURIComponent(selectedCampusFilter)}`
        : '/api/admin/dashboard-data';

      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setDashboardData(data);
        if (data.clubs.length > 0 && (!selectedClubId || !data.clubs.some(c => c.id === selectedClubId))) {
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
      const interval = setInterval(fetchDashboardData, 4000);
      return () => clearInterval(interval);
    }
  }, [isAdminLoggedIn, selectedCampusFilter]);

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
        setLoginError(data.detail || 'Invalid Admin ID or password.');
        setLoading(false);
        return;
      }

      sessionStorage.setItem('adminToken', JSON.stringify(data.admin));
      setAdminUser(data.admin);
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
    setAdminUser(null);
    setIsAdminLoggedIn(false);
  };

  // Trigger feedback alert
  const triggerAlert = (type, message) => {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 4000);
  };

  // Submit Add Campus
  const handleAddCampus = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/add-campus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCampusName.trim(),
          code: newCampusCode.trim(),
          location: newCampusLocation.trim(),
          description: newCampusDesc.trim()
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `Campus '${data.campus.name}' (${data.campus.code}) created!`);
        setShowAddCampusModal(false);
        setNewCampusName('');
        setNewCampusCode('');
        setNewCampusLocation('');
        setNewCampusDesc('');
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to add campus.');
      }
    } catch (err) {
      triggerAlert('error', 'Error creating campus.');
    }
  };

  // Open Edit Campus Modal
  const openEditCampusModal = (campus) => {
    setEditCampusId(campus.id);
    setEditCampusName(campus.name || '');
    setEditCampusCode(campus.code || '');
    setEditCampusLocation(campus.location || '');
    setEditCampusDesc(campus.description || '');
    setEditCampusActive(campus.is_active !== undefined ? campus.is_active : 1);
    setShowEditCampusModal(true);
  };

  // Submit Update Campus
  const handleUpdateCampus = async (e) => {
    e.preventDefault();
    if (!editCampusName.trim() || !editCampusCode.trim()) {
      triggerAlert('error', 'Campus name and code are required.');
      return;
    }

    try {
      const res = await fetch(`/api/admin/update-campus/${editCampusId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editCampusName.trim(),
          code: editCampusCode.trim().toUpperCase(),
          location: editCampusLocation.trim() || null,
          description: editCampusDesc.trim() || null,
          is_active: editCampusActive ? 1 : 0
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        triggerAlert('success', `✓ Campus '${data.campus.name}' updated successfully!`);
        setShowEditCampusModal(false);
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to update campus.');
      }
    } catch (err) {
      triggerAlert('error', 'Error updating campus.');
    }
  };

  // Delete Campus
  const handleDeleteCampus = async (campusId, campusName) => {
    if (!window.confirm(`Are you sure you want to delete campus '${campusName}'?`)) return;

    try {
      const res = await fetch(`/api/admin/delete-campus/${campusId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `Campus '${campusName}' removed.`);
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to delete campus.');
      }
    } catch (err) {
      triggerAlert('error', 'Error deleting campus.');
    }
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
        triggerAlert('success', `Club '${data.club.name}' created for ${data.club.campus}!`);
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
        triggerAlert('success', `Candidate '${data.candidate.student_name}' registered successfully!`);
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
        triggerAlert('success', `Student '${data.student.name}' registered for ${data.student.campus}.`);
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

  // Bulk CSV Upload Handler with dynamic header detection
  const handleBulkUpload = async (e) => {
    e.preventDefault();
    if (!bulkCsvText.trim()) {
      triggerAlert('error', 'Please paste CSV rows or select a CSV file.');
      return;
    }

    const lines = bulkCsvText.trim().split(/\r?\n/);
    if (lines.length === 0) return;

    // Helper to parse a CSV line with quotes support
    const parseCsvLine = (text) => {
      const result = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === '"') {
          if (inQuotes && text[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += char;
        }
      }
      result.push(cur.trim());
      return result.map(s => s.replace(/^["']|["']$/g, '').trim());
    };

    const firstLineCols = parseCsvLine(lines[0]);
    let hasHeader = false;
    let headerMap = {
      enrollment_id: -1,
      name: -1,
      email: -1,
      department: -1,
      campus: -1
    };

    firstLineCols.forEach((col, idx) => {
      const lower = col.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (lower.includes('enrollment') || lower === 'id' || lower === 'studentid') {
        headerMap.enrollment_id = idx;
        hasHeader = true;
      } else if (lower === 'name' || lower.includes('studentname')) {
        headerMap.name = idx;
        hasHeader = true;
      } else if (lower.includes('email') || lower.includes('mail') || lower.includes('studentcampusemail')) {
        headerMap.email = idx;
        hasHeader = true;
      } else if (lower.includes('school') || lower.includes('dept') || lower.includes('department')) {
        headerMap.department = idx;
        hasHeader = true;
      } else if (lower.includes('center') || lower.includes('campus') || lower.includes('location')) {
        headerMap.campus = idx;
        hasHeader = true;
      }
    });

    const normalizeCampus = (raw) => {
      if (!raw) return bulkDefaultCampus;
      const lower = raw.toLowerCase().trim();
      if (lower.includes('bengaluru') || lower.includes('bangalore') || lower === 'blr') return 'Bengaluru Campus';
      if (lower.includes('noida') || lower === 'noi') return 'Noida Campus';
      if (lower.includes('lucknow') || lower === 'lko') return 'Lucknow Campus';
      if (lower.includes('pune') || lower === 'pun') return 'Pune Campus';
      return raw.trim();
    };

    const startIndex = hasHeader ? 1 : 0;
    const students = [];

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = parseCsvLine(line);
      if (cols.length === 0) continue;

      let enrollmentId = '';
      let name = '';
      let email = '';
      let dept = '';
      let campus = '';

      if (hasHeader && headerMap.enrollment_id !== -1 && headerMap.name !== -1) {
        enrollmentId = cols[headerMap.enrollment_id] || '';
        name = cols[headerMap.name] || '';
        email = headerMap.email !== -1 ? cols[headerMap.email] || '' : '';
        dept = headerMap.department !== -1 ? cols[headerMap.department] || 'General Studies' : 'General Studies';
        campus = headerMap.campus !== -1 ? normalizeCampus(cols[headerMap.campus]) : bulkDefaultCampus;
      } else {
        // Positional fallback:
        // If 8 columns matching Excel: [Enrollment ID, Name, Status, Batch, Batch Year, School, Center, Student Campus email]
        if (cols.length >= 8) {
          enrollmentId = cols[0] || '';
          name = cols[1] || '';
          dept = cols[5] || 'General Studies';
          campus = normalizeCampus(cols[6]);
          email = cols[7] || '';
        } else {
          enrollmentId = cols[0] || '';
          name = cols[1] || '';
          email = cols[2] || '';
          dept = cols[3] || 'General Studies';
          campus = cols[4] ? normalizeCampus(cols[4]) : bulkDefaultCampus;
        }
      }

      if (enrollmentId && name) {
        students.push({
          enrollment_id: enrollmentId,
          name: name,
          email: email,
          department: dept,
          campus: campus || bulkDefaultCampus
        });
      }
    }

    if (students.length === 0) {
      triggerAlert('error', 'No valid student records found in input.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/bulk-upload-students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ students })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        triggerAlert('success', `✓ ${data.message}`);
        setShowBulkUploadModal(false);
        setBulkCsvText('');
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to process bulk upload.');
      }
    } catch (err) {
      triggerAlert('error', 'Network error during bulk student upload.');
    } finally {
      setLoading(false);
    }
  };

  // File Upload Helper for CSV
  const handleCsvFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setBulkCsvText(event.target.result || '');
    };
    reader.readAsText(file);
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

  // Delete Individual Student
  const handleDeleteStudent = async (enrollmentId, name) => {
    if (!window.confirm(`Are you sure you want to delete student '${name}' (${enrollmentId})?`)) return;

    try {
      const res = await fetch(`/api/admin/student/${encodeURIComponent(enrollmentId)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `Student '${name}' deleted.`);
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to delete student.');
      }
    } catch (err) {
      triggerAlert('error', 'Error deleting student.');
    }
  };

  // Clear All Students
  const handleClearAllStudents = async () => {
    const campusMsg = selectedCampusFilter ? `for ${selectedCampusFilter}` : 'across ALL campuses';
    if (!window.confirm(`⚠️ DANGER: Are you sure you want to delete all students ${campusMsg}? This action cannot be undone.`)) return;

    try {
      const url = selectedCampusFilter 
        ? `/api/admin/clear-students?campus=${encodeURIComponent(selectedCampusFilter)}`
        : '/api/admin/clear-students';

      const res = await fetch(url, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        triggerAlert('success', `✓ ${data.message}`);
        fetchDashboardData();
      } else {
        triggerAlert('error', data.detail || 'Failed to clear students.');
      }
    } catch (err) {
      triggerAlert('error', 'Error clearing students.');
    }
  };

  const selectedClub = dashboardData.clubs.find(c => c.id === selectedClubId) || dashboardData.clubs[0];

  // 1. If not logged in -> Show dedicated Admin ID Login Form
  if (!isAdminLoggedIn) {
    return (
      <div className="clean-card" style={{ maxWidth: '460px', margin: '3rem auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{ width: '56px', height: '56px', background: 'var(--primary-light)', border: '1.5px solid var(--primary-border)', borderRadius: 'var(--radius-md)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <Lock size={28} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Admin Console Sign In</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Authorized Election Officers & System Administrators Only. Students have no access to this portal.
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
            <label className="form-label" htmlFor="adminUser">Admin ID / Officer Username *</label>
            <input 
              type="text" 
              id="adminUser"
              className="form-control"
              placeholder="e.g. ADM-OFFICER-01 or admin"
              value={loginUsername}
              onChange={(e) => setLoginUsername(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="adminPass">Admin Password *</label>
            <input 
              type="password" 
              id="adminPass"
              className="form-control"
              placeholder="Enter admin password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              required
            />
          </div>

          <button 
            type="submit" 
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '0.5rem', padding: '0.85rem' }}
            disabled={loading}
          >
            {loading ? 'Authenticating Officer...' : 'Authenticate & Open Dashboard ➔'}
          </button>
        </form>

        <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <div>Default Officer ID: <code>ADM-OFFICER-01</code> (Pass: <code>admin123</code>)</div>
          <div>Superadmin ID: <code>ADM-SUPER-01</code> (Pass: <code>supersecret123</code>)</div>
        </div>
      </div>
    );
  }

  // Filtered lists for sub-tabs
  const filteredStudents = dashboardData.students.filter(s => {
    const q = studentSearch.toLowerCase();
    return s.name.toLowerCase().includes(q) || 
           s.enrollment_id.toLowerCase().includes(q) || 
           (s.email && s.email.toLowerCase().includes(q)) || 
           s.campus.toLowerCase().includes(q);
  });

  const filteredLogs = dashboardData.voter_logs.filter(l => {
    const q = logSearch.toLowerCase();
    return l.student_name.toLowerCase().includes(q) || 
           l.student_id.toLowerCase().includes(q) || 
           l.club_name.toLowerCase().includes(q) || 
           l.candidate_name.toLowerCase().includes(q) || 
           l.student_campus.toLowerCase().includes(q) ||
           l.vote_id.toLowerCase().includes(q);
  });

  // 2. Admin Dashboard with Multi-Tab Management
  return (
    <div>
      {/* Top Header Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 700 }}>Admin Operations Console</h2>
            <span style={{ fontSize: '0.75rem', background: 'var(--primary-light)', color: 'var(--primary)', border: '1px solid var(--primary-border)', padding: '3px 8px', borderRadius: 'var(--radius-full)', fontWeight: 700 }}>
              Officer: {adminUser?.id || 'ADM-OFFICER-01'}
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Multi-Campus Election Management & Live SQLite Audit Registry
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button className="btn btn-secondary" onClick={fetchDashboardData} style={{ fontSize: '0.85rem', padding: '0.5rem 0.9rem' }}>
            <RefreshCw size={15} /> Sync
          </button>
          <button className="btn btn-secondary" onClick={handleLogout} style={{ fontSize: '0.85rem', padding: '0.5rem 0.9rem', color: 'var(--danger)' }}>
            <LogOut size={15} /> Log Out
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {alert && (
        <div className={`alert ${alert.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {alert.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{alert.message}</span>
        </div>
      )}

      {/* METRICS STATS GRID */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-title">Total Ballots Cast</div>
          <div className="stat-value" style={{ color: 'var(--primary)' }}>{dashboardData.total_votes}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Registered Campuses</div>
          <div className="stat-value" style={{ color: 'var(--text-main)' }}>{dashboardData.total_campuses}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Active Club Elections</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>{dashboardData.total_clubs}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Registered Students</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>{dashboardData.total_students}</div>
        </div>
      </div>

      {/* ADMIN SUB-NAVIGATION TABS */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', background: 'var(--bg-surface)', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button 
            className={`btn ${adminTab === 'overview' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
            onClick={() => setAdminTab('overview')}
          >
            📊 Live Overview
          </button>
          <button 
            className={`btn ${adminTab === 'campuses' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
            onClick={() => setAdminTab('campuses')}
          >
            🏛️ Campuses ({dashboardData.total_campuses})
          </button>
          <button 
            className={`btn ${adminTab === 'clubs' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
            onClick={() => setAdminTab('clubs')}
          >
            🗳️ Clubs & Candidates
          </button>
          <button 
            className={`btn ${adminTab === 'students' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
            onClick={() => setAdminTab('students')}
          >
            👥 Students Registry
          </button>
          <button 
            className={`btn ${adminTab === 'audit' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.88rem', padding: '0.45rem 1rem' }}
            onClick={() => setAdminTab('audit')}
          >
            🪪 Audit Logs ({dashboardData.voter_logs.length})
          </button>
        </div>

        {/* Global Campus Filter dropdown */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Filter size={16} color="var(--text-muted)" />
          <select 
            className="form-control"
            value={selectedCampusFilter}
            onChange={(e) => setSelectedCampusFilter(e.target.value)}
            style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
          >
            <option value="">🌐 All Campuses</option>
            {dashboardData.campuses.map(c => (
              <option key={c.id} value={c.name}>{c.name} ({c.code})</option>
            ))}
          </select>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: OVERVIEW & LIVE STANDINGS */}
      {/* ========================================================================= */}
      {adminTab === 'overview' && (
        <div>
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
                <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong>{selectedClub.name}</strong> • 📍 <span>{selectedClub.campus}</span>
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
                    🗳️ {selectedClub.votes_cast || 0} Total Votes
                  </span>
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: CAMPUSES MANAGEMENT SECTION */}
      {/* ========================================================================= */}
      {adminTab === 'campuses' && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.3rem' }}>🏛️ University Campuses Registry</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Manage campus branches, geographical divisions, and their associated students and elections.
              </p>
            </div>

            <button className="btn btn-primary" onClick={() => setShowAddCampusModal(true)}>
              <PlusCircle size={18} /> Add New Campus
            </button>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Campus Code</th>
                  <th>Campus Name</th>
                  <th>Location / Zone</th>
                  <th>Description</th>
                  <th>Students</th>
                  <th>Clubs</th>
                  <th>Votes Cast</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {dashboardData.campuses.map(campus => (
                  <tr key={campus.id}>
                    <td>
                      <span style={{ fontWeight: 800, color: 'var(--primary)', background: 'var(--primary-light)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                        {campus.code}
                      </span>
                    </td>
                    <td><strong>{campus.name}</strong></td>
                    <td style={{ color: 'var(--text-secondary)' }}>📍 {campus.location || '—'}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem', maxWidth: '240px' }}>{campus.description || '—'}</td>
                    <td><strong>{campus.students_count || 0}</strong></td>
                    <td><strong>{campus.clubs_count || 0}</strong></td>
                    <td><span style={{ color: 'var(--success)', fontWeight: 700 }}>{campus.votes_count || 0}</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button 
                          className="btn btn-secondary"
                          style={{ padding: '4px 8px', color: 'var(--primary)' }}
                          onClick={() => openEditCampusModal(campus)}
                          title="Edit Campus"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button 
                          className="btn btn-secondary"
                          style={{ padding: '4px 8px', color: 'var(--danger)' }}
                          onClick={() => handleDeleteCampus(campus.id, campus.name)}
                          title="Delete Campus"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: CLUBS & CANDIDATES MANAGEMENT */}
      {/* ========================================================================= */}
      {adminTab === 'clubs' && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.3rem' }}>🗳️ Election Clubs & Candidates</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Create club elections tied to specific campuses and assign candidates.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn btn-primary" onClick={openAddClubModal}>
                <PlusCircle size={16} /> Add Election Club
              </button>
              <button className="btn btn-emerald" onClick={() => openAddCandidateModal()}>
                <PlusCircle size={16} /> Assign Candidate
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {dashboardData.clubs.map(club => (
              <div key={club.id} style={{ background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-md)', padding: '1.25rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <h4 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{club.name}</h4>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>📍 Campus: <strong>{club.campus}</strong> • {club.description || 'General Election'}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button 
                      className="btn btn-secondary"
                      style={{ fontSize: '0.78rem', padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => openAddCandidateModal(club.campus, club.id)}
                    >
                      <PlusCircle size={14} /> Add Candidate
                    </button>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)', background: '#ffffff', padding: '4px 10px', borderRadius: 'var(--radius-full)', border: '1px solid var(--primary-border)' }}>
                      📊 {club.votes_cast || 0} Votes Cast
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {club.candidates && club.candidates.length > 0 ? (
                    club.candidates.map(cand => (
                      <div key={cand.id} style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{cand.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{cand.student_id} • {cand.votes} votes</div>
                        </div>
                        <button 
                          style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '2px' }}
                          onClick={() => handleDeleteCandidate(cand.id, cand.name)}
                          title="Remove candidate"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No candidates registered yet.</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: STUDENTS REGISTRY */}
      {/* ========================================================================= */}
      {adminTab === 'students' && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.3rem' }}>👥 Authorized Students Registry</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Pre-register eligible student accounts and assign their voting campus.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <input 
                  type="text" 
                  className="form-control"
                  placeholder="Search students..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  style={{ paddingLeft: '32px', fontSize: '0.85rem' }}
                />
                <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              </div>

              <button className="btn btn-secondary" onClick={openBulkUploadModal}>
                📥 Bulk Import CSV
              </button>
              <button className="btn btn-primary" onClick={openAddStudentModal}>
                <PlusCircle size={16} /> Register Student
              </button>
              <button 
                className="btn btn-secondary" 
                style={{ color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                onClick={handleClearAllStudents}
                title="Delete all student records"
              >
                <Trash2 size={16} /> Clear All Students
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Enrollment ID</th>
                  <th>Student Name</th>
                  <th>Email ID (Gmail / Campus)</th>
                  <th>Department</th>
                  <th>Assigned Campus</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length > 0 ? (
                  filteredStudents.map(s => (
                    <tr key={s.enrollment_id}>
                      <td><strong>{s.enrollment_id}</strong></td>
                      <td>{s.name}</td>
                      <td><code style={{ color: 'var(--primary)' }}>{s.email || '—'}</code></td>
                      <td>{s.department || '—'}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--primary-light)', color: 'var(--primary)', padding: '2px 8px', borderRadius: 'var(--radius-sm)', fontWeight: 600, fontSize: '0.82rem' }}>
                          <MapPin size={12} /> {s.campus}
                        </span>
                      </td>
                      <td>
                        <button 
                          className="btn btn-secondary"
                          style={{ padding: '4px 8px', color: 'var(--danger)' }}
                          onClick={() => handleDeleteStudent(s.enrollment_id, s.name)}
                          title="Delete Student"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      No students found. Use "📥 Bulk Import CSV" or "➕ Register Student" above to add students.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: VOTER TURNOUT AUDIT LOGS */}
      {/* ========================================================================= */}
      {adminTab === 'audit' && (
        <div className="clean-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.3rem' }}>🪪 Verified Voter Records & Turnout Log</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Immutable database log of individual ballots with receipt codes, voter IDs, and timestamps.
              </p>
            </div>

            <div style={{ position: 'relative' }}>
              <input 
                type="text" 
                className="form-control"
                placeholder="Search audit logs..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                style={{ paddingLeft: '32px', fontSize: '0.85rem' }}
              />
              <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            </div>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Receipt Code</th>
                  <th>Student ID</th>
                  <th>Voter Name</th>
                  <th>Campus</th>
                  <th>Club Election</th>
                  <th>Candidate Chosen</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length > 0 ? (
                  filteredLogs.map(log => (
                    <tr key={log.vote_id}>
                      <td><code style={{ color: 'var(--success)' }}>{log.vote_id}</code></td>
                      <td><strong>{log.student_id}</strong></td>
                      <td>{log.student_name}</td>
                      <td>📍 {log.student_campus}</td>
                      <td>{log.club_name}</td>
                      <td><span style={{ color: 'var(--primary)', fontWeight: 600 }}>{log.candidate_name}</span></td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{log.voted_at}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                      No vote records matching query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD CAMPUS */}
      {/* ========================================================================= */}
      {showAddCampusModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <h3 style={{ fontSize: '1.3rem', marginBottom: '1rem' }}>🏛️ Register New Campus</h3>
            <form onSubmit={handleAddCampus}>
              <div className="form-group">
                <label className="form-label">Campus Name *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. East Innovation Campus"
                  value={newCampusName}
                  onChange={(e) => setNewCampusName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Campus Code * (Short Identifier)</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. EAST"
                  value={newCampusCode}
                  onChange={(e) => setNewCampusCode(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Location / Address</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Sector 12, Technology Corridor"
                  value={newCampusLocation}
                  onChange={(e) => setNewCampusLocation(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea 
                  className="form-control" 
                  rows={2} 
                  placeholder="Campus academic departments and details..."
                  value={newCampusDesc}
                  onChange={(e) => setNewCampusDesc(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddCampusModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Campus
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIT CAMPUS */}
      {/* ========================================================================= */}
      {showEditCampusModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.3rem', margin: 0 }}>✏️ Edit Campus Details</h3>
              <button 
                type="button" 
                onClick={() => setShowEditCampusModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateCampus}>
              <div className="form-group">
                <label className="form-label">Campus Name *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Pune Campus"
                  value={editCampusName}
                  onChange={(e) => setEditCampusName(e.target.value)}
                  required
                />
                <small style={{ color: 'var(--text-muted)', fontSize: '0.78rem', display: 'block', marginTop: '4px' }}>
                  Renaming will automatically update all existing students and clubs linked to this campus.
                </small>
              </div>

              <div className="form-group">
                <label className="form-label">Campus Code * (Short Identifier)</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. PUN"
                  value={editCampusCode}
                  onChange={(e) => setEditCampusCode(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Location / Address</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Hinjewadi Tech Park, Pune"
                  value={editCampusLocation}
                  onChange={(e) => setEditCampusLocation(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea 
                  className="form-control" 
                  rows={2} 
                  placeholder="Campus academic details..."
                  value={editCampusDesc}
                  onChange={(e) => setEditCampusDesc(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowEditCampusModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD CLUB */}
      {/* ========================================================================= */}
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
                  placeholder="e.g. Data Science & AI Society"
                  value={newClubName}
                  onChange={(e) => setNewClubName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Assign to Campus *</label>
                <select 
                  className="form-control"
                  value={newClubCampus}
                  onChange={(e) => setNewClubCampus(e.target.value)}
                  required
                >
                  {(dashboardData.all_campuses && dashboardData.all_campuses.length > 0 ? dashboardData.all_campuses : dashboardData.campuses).map(c => (
                    <option key={c.id} value={c.name}>{c.name} ({c.code})</option>
                  ))}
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

      {/* ========================================================================= */}
      {/* MODAL: ADD CANDIDATE */}
      {/* ========================================================================= */}
      {showAddCandidateModal && (() => {
        const campusOptions = dashboardData.all_campuses && dashboardData.all_campuses.length > 0 
          ? dashboardData.all_campuses 
          : dashboardData.campuses;
        const studentPool = dashboardData.all_students || dashboardData.students || [];
        const clubPool = dashboardData.all_clubs || dashboardData.clubs || [];
        const campusStudents = studentPool.filter(s => !newCandCampus || s.campus.toLowerCase() === newCandCampus.toLowerCase());
        const campusClubs = clubPool.filter(c => !newCandCampus || c.campus.toLowerCase() === newCandCampus.toLowerCase());

        return (
          <div className="modal-overlay">
            <div className="modal-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '1.3rem', margin: 0 }}>➕ Register Student as Candidate</h3>
                <button 
                  type="button" 
                  onClick={() => setShowAddCandidateModal(false)}
                  style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)' }}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddCandidate}>
                {/* 1. CAMPUS SELECTOR */}
                <div className="form-group">
                  <label className="form-label">📍 1. Select Campus *</label>
                  <select 
                    className="form-control"
                    value={newCandCampus}
                    onChange={(e) => {
                      const selectedCamp = e.target.value;
                      setNewCandCampus(selectedCamp);
                      setNewCandStudentId('');
                      const filteredClubs = clubPool.filter(c => c.campus.toLowerCase() === selectedCamp.toLowerCase());
                      if (filteredClubs.length > 0) {
                        setNewCandClubId(filteredClubs[0].id);
                      } else {
                        setNewCandClubId('');
                      }
                    }}
                    required
                  >
                    {campusOptions.map(c => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. STUDENT SELECTOR */}
                <div className="form-group">
                  <label className="form-label">
                    👤 2. Select Registered Student from {newCandCampus || 'Campus'} *
                  </label>
                  <select 
                    className="form-control" 
                    value={newCandStudentId}
                    onChange={(e) => setNewCandStudentId(e.target.value)}
                    required
                  >
                    <option value="">-- Choose Student ({campusStudents.length} available) --</option>
                    {campusStudents.map(s => (
                      <option key={s.enrollment_id} value={s.enrollment_id}>
                        {s.name} ({s.enrollment_id} - {s.department || 'General'})
                      </option>
                    ))}
                  </select>
                  {campusStudents.length === 0 && (
                    <small style={{ color: 'var(--danger)', fontSize: '0.8rem', display: 'block', marginTop: '4px' }}>
                      ⚠️ No students found for {newCandCampus}. Please add students to this campus in the Students tab first.
                    </small>
                  )}
                </div>

                {/* 3. ELECTION CLUB SELECTOR */}
                <div className="form-group">
                  <label className="form-label">
                    🗳️ 3. Election Club ({newCandCampus}) *
                  </label>
                  <select 
                    className="form-control"
                    value={newCandClubId}
                    onChange={(e) => setNewCandClubId(e.target.value)}
                    required
                  >
                    <option value="">-- Choose Election Club ({campusClubs.length} available) --</option>
                    {campusClubs.map(c => (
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
                  <button type="submit" className="btn btn-emerald" disabled={campusStudents.length === 0}>
                    Register Candidate
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODAL: ADD STUDENT */}
      {/* ========================================================================= */}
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
                <label className="form-label">Email ID (Gmail / College ID)</label>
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
                <label className="form-label">Campus Assignment *</label>
                <select 
                  className="form-control"
                  value={newStudentCampus}
                  onChange={(e) => setNewStudentCampus(e.target.value)}
                  required
                >
                  {(dashboardData.all_campuses && dashboardData.all_campuses.length > 0 ? dashboardData.all_campuses : dashboardData.campuses).map(c => (
                    <option key={c.id} value={c.name}>{c.name} ({c.code})</option>
                  ))}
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

      {/* ========================================================================= */}
      {/* MODAL: BULK CSV UPLOAD STUDENTS */}
      {/* ========================================================================= */}
      {showBulkUploadModal && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '640px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.3rem' }}>📥 Bulk Upload Students (CSV)</h3>
              <button 
                type="button" 
                onClick={() => setShowBulkUploadModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Upload a <code>.csv</code> file or paste CSV rows below. Columns: <strong>Enrollment ID, Name, Email, Department, Campus</strong>.
            </p>

            <form onSubmit={handleBulkUpload}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Default Campus (for rows without campus specified):</label>
                <select 
                  className="form-control"
                  value={bulkDefaultCampus}
                  onChange={(e) => setBulkDefaultCampus(e.target.value)}
                >
                  {(dashboardData.all_campuses && dashboardData.all_campuses.length > 0 ? dashboardData.all_campuses : dashboardData.campuses).map(c => (
                    <option key={c.id} value={c.name}>{c.name} ({c.code})</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Option A: Choose CSV File</label>
                <input 
                  type="file" 
                  accept=".csv,text/csv" 
                  className="form-control"
                  onChange={handleCsvFileSelect}
                  style={{ fontSize: '0.85rem' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label className="form-label" style={{ margin: 0 }}>Option B: Paste CSV Content</label>
                  <button 
                    type="button" 
                    className="btn btn-secondary"
                    style={{ fontSize: '0.72rem', padding: '2px 6px' }}
                    onClick={() => {
                      setBulkCsvText(`enrollment_id,name,email,department,campus
0801CS221001,Aarav Patel,aarav.patel@campus.edu,Computer Science,Bengaluru Campus
0801CS221002,Ishaan Sharma,ishaan.sharma@campus.edu,Electronics,Bengaluru Campus
0801CS221003,Diya Sengupta,diya.sengupta@campus.edu,Artificial Intelligence,Noida Campus
0801CS221004,Rohan Mehra,rohan.mehra@campus.edu,Cyber Security,Noida Campus
0801CS221005,Ananya Mishra,ananya.mishra@campus.edu,Finance & Analytics,Lucknow Campus
0801CS221006,Tanvi Kulkarni,tanvi.kulkarni@campus.edu,Design & Animation,Pune Campus`);
                    }}
                  >
                    Load Sample Template
                  </button>
                </div>
                <textarea 
                  className="form-control" 
                  rows={7}
                  placeholder={`enrollment_id,name,email,department,campus\n0801CS221001,Aarav Patel,aarav@campus.edu,Computer Science,Bengaluru Campus\n0801CS221002,Ishaan Sharma,ishaan@campus.edu,Electronics,Noida Campus`}
                  value={bulkCsvText}
                  onChange={(e) => setBulkCsvText(e.target.value)}
                  style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowBulkUploadModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading || !bulkCsvText.trim()}>
                  {loading ? 'Importing Students...' : 'Upload & Register All Students ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

