import { apiClient } from './client';

export const superadminApi = {
  googleLogin: (idToken) =>
    apiClient('/api/superadmin/google-login', {
      method: 'POST',
      body: { id_token: idToken }
    }),

  // Admin accounts CRUD
  getAdmins: () => apiClient('/api/superadmin/admins'),

  addAdmin: (data) =>
    apiClient('/api/superadmin/admins', {
      method: 'POST',
      body: data
    }),

  updateAdmin: (adminId, data) =>
    apiClient(`/api/superadmin/admins/${adminId}`, {
      method: 'PUT',
      body: data
    }),

  deleteAdmin: (adminId) =>
    apiClient(`/api/superadmin/admins/${adminId}`, {
      method: 'DELETE'
    }),

  // Access Request Tickets
  getRequests: (status = '') => {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiClient(`/api/superadmin/requests${query}`);
  },

  createRequest: (data) =>
    apiClient('/api/superadmin/requests/create', {
      method: 'POST',
      body: data
    }),

  approveRequest: (ticketId) =>
    apiClient(`/api/superadmin/requests/${ticketId}/approve`, {
      method: 'POST'
    }),

  rejectRequest: (ticketId) =>
    apiClient(`/api/superadmin/requests/${ticketId}/reject`, {
      method: 'POST'
    }),

  deleteRequest: (ticketId) =>
    apiClient(`/api/superadmin/requests/${ticketId}`, {
      method: 'DELETE'
    }),

  // Voter Turnout & Vote Reset Management
  getVoterTurnouts: (campus = '') => {
    const query = campus ? `?campus=${encodeURIComponent(campus)}` : '';
    return apiClient(`/api/superadmin/voter-turnouts${query}`);
  },

  resetVoterVotes: (studentId, clubId = '') => {
    const query = clubId ? `?club_id=${encodeURIComponent(clubId)}` : '';
    return apiClient(`/api/superadmin/voters/${encodeURIComponent(studentId)}/reset-votes${query}`, {
      method: 'POST'
    });
  },

  resetVoteById: (voteId) =>
    apiClient(`/api/superadmin/votes/${encodeURIComponent(voteId)}/reset`, {
      method: 'POST'
    }),

  resetElection: (campus = '') => {
    const query = campus && campus !== 'all' ? `?campus=${encodeURIComponent(campus)}` : '';
    return apiClient(`/api/superadmin/reset-election${query}`, {
      method: 'POST'
    });
  },

  // Candidate Listing
  getCandidates: (campus = '') => {
    const query = campus ? `?campus=${encodeURIComponent(campus)}` : '';
    return apiClient(`/api/superadmin/candidates${query}`);
  },

  // Campus Voting Control
  getCampuses: (activeOnly = false) =>
    apiClient(`/api/superadmin/campuses?active_only=${activeOnly}`),

  toggleCampusVoting: (campusId, isVotingActive = null) => {
    const query = isVotingActive !== null ? `?is_voting_active=${isVotingActive ? 1 : 0}` : '';
    return apiClient(`/api/superadmin/campuses/${campusId}/toggle-voting${query}`, {
      method: 'POST'
    });
  }
};
