import React from 'react';
import { Search } from 'lucide-react';
import { formatTimestamp } from '../../../utils/dateFormatter';

export default function AuditLogsTab({
  voterLogs = [],
  logSearch,
  setLogSearch
}) {
  const filteredLogs = voterLogs.filter(l => {
    const q = logSearch.toLowerCase();
    return (l.student_name && l.student_name.toLowerCase().includes(q)) || 
           (l.student_id && l.student_id.toLowerCase().includes(q)) || 
           (l.student_email && l.student_email.toLowerCase().includes(q)) || 
           (l.club_name && l.club_name.toLowerCase().includes(q)) || 
           (l.student_campus && l.student_campus.toLowerCase().includes(q)) ||
           (l.vote_id && l.vote_id.toLowerCase().includes(q));
  });

  return (
    <div className="clean-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h3 style={{ fontSize: '1.3rem' }}>🪪 Verified Voter Records & Turnout Log</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Immutable turnout log of student voting participation and receipt codes (strictly anonymized — candidate choices are kept confidential).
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
              <th>Department</th>
              <th>Campus</th>
              <th>Club Election</th>
              <th>Office / Position</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length > 0 ? (
              filteredLogs.map(log => (
                <tr key={log.vote_id}>
                  <td><code style={{ color: 'var(--success)' }}>{log.vote_id}</code></td>
                  <td><strong>{log.student_id}</strong></td>
                  <td>
                    <div>{log.student_name}</div>
                    {log.student_email && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{log.student_email}</div>}
                  </td>
                  <td>{log.student_department || '—'}</td>
                  <td>📍 {log.student_campus}</td>
                  <td><span style={{ fontWeight: 600 }}>{log.club_name}</span></td>
                  <td>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      background: log.position === 'Vice President' ? '#ccfbf1' : 'var(--primary-light)',
                      color: log.position === 'Vice President' ? '#0f766e' : 'var(--primary)',
                      border: `1px solid ${log.position === 'Vice President' ? '#99f6e4' : 'var(--primary-border)'}`
                    }}>
                      {log.position === 'Vice President' ? 'Vice President' : 'President'}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{formatTimestamp(log.voted_at)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  No vote turnout records matching query.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
