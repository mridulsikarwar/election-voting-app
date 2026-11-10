import React from 'react';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import Modal from '../common/Modal';
import { formatTimestamp } from '../../utils/dateFormatter';

export default function VoteReceiptStep({ receiptData, onSignOut }) {
  if (!receiptData) return null;

  return (
    <Modal isOpen={true} maxWidth="640px">
      <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
        <div style={{ width: '56px', height: '56px', background: 'var(--success-light)', border: '1px solid var(--success-border)', borderRadius: '50%', color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
          <ShieldCheck size={32} />
        </div>
        <h2 style={{ fontSize: '1.5rem', color: 'var(--text-main)' }}>Official Voting Receipt</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
          Your ballot has been securely committed to SQLite for <strong>{receiptData.student_campus}</strong>.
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
          <span className="receipt-val">{formatTimestamp(receiptData.timestamp)}</span>
        </div>

        {/* Individual Club Ballots Breakdown (Strictly Anonymized - No Candidate Name) */}
        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-medium)' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '8px', color: 'var(--text-secondary)' }}>
            🗳️ Recorded Club Ballots ({receiptData.ballots?.length || 0}):
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {receiptData.ballots && receiptData.ballots.map(ballot => (
              <div key={ballot.vote_id} style={{ padding: '10px 14px', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)' }}>{ballot.club_name}</span>
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '1px 8px',
                      borderRadius: 'var(--radius-full)',
                      background: ballot.position === 'Vice President' ? '#ccfbf1' : 'var(--primary-light)',
                      color: ballot.position === 'Vice President' ? '#0f766e' : 'var(--primary)'
                    }}>
                      {ballot.position === 'Vice President' ? 'Vice President' : 'President'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: '2px' }}>
                    Receipt Code: <span style={{ color: 'var(--success)', fontWeight: 600 }}>{ballot.vote_id}</span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    gap: '4px',
                    padding: '3px 10px', 
                    background: 'var(--success-light)', 
                    color: 'var(--success)', 
                    borderRadius: 'var(--radius-full)', 
                    fontWeight: 700, 
                    fontSize: '0.78rem',
                    border: '1px solid var(--success-border)'
                  }}>
                    <CheckCircle2 size={13} /> Ballot Recorded
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <button 
          type="button" 
          className="btn btn-primary" 
          style={{ width: '100%', padding: '0.75rem', fontSize: '0.95rem' }}
          onClick={onSignOut}
        >
          Done & Sign Out
        </button>
      </div>
    </Modal>
  );
}
