import React, { useState } from 'react';
import { MdReceipt, MdCheckCircle, MdError, MdHourglassEmpty, MdCode, MdSearch, MdRefresh, MdUndo } from 'react-icons/md';
import AdminPaymentBenchmark from './AdminPaymentBenchmark';


const AdminPayments = ({ payments, loading, total, page, limit, onPageChange, statusFilter, setStatusFilter, onVerifyPayment, onRefundPayment }) => {
    const [selectedRawData, setSelectedRawData] = useState(null);
    const [refundTarget, setRefundTarget] = useState(null);
    const [refundReason, setRefundReason] = useState('Admin requested refund');

    const getStatusChip = (status) => {
        const s = (status || '').toLowerCase();
        if (s === 'success') {
            return (
                <span className="status-chip operational" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid #10b981' }}>
                    <MdCheckCircle size={14} /> SUCCESS
                </span>
            );
        } else if (s === 'failed' || s === 'cancelled' || s === 'refunded' || s === 'refund_pending') {
            return (
                <span className="status-chip inactive" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid #ef4444' }}>
                    <MdError size={14} /> {(s || 'FAILED').toUpperCase()}
                </span>
            );
        }
        return (
            <span className="status-chip" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#eab308', border: '1px solid #eab308', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <MdHourglassEmpty size={14} /> {s.toUpperCase() || 'PENDING'}
            </span>
        );
    };

    return (
        <div className="tab-pane fade-in">
            <div className="admin-panel-card">
                <div className="panel-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                        <h3><MdReceipt size={22} color="var(--primary-color)" /> System Payment Ledger</h3>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            Real-time tracking & inspection of all subscription payments, gateway payloads, and transaction references.
                        </p>
                    </div>

                    {/* Filter controls */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="admin-form-input"
                            style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', borderRadius: '8px' }}
                        >
                            <option value="">All Statuses</option>
                            <option value="success">Success Only</option>
                            <option value="requires_action">Requires Action</option>
                            <option value="pending">Pending</option>
                            <option value="failed">Failed</option>
                            <option value="refunded">Refunded</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className="admin-loading-container">
                        <div className="admin-spinner" />
                        <p>Loading payment records...</p>
                    </div>
                ) : payments.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                        <MdReceipt size={48} style={{ opacity: 0.4 }} />
                        <h4 style={{ marginTop: '0.75rem' }}>No Payment Records Found</h4>
                        <p style={{ fontSize: '0.85rem' }}>Transactions initiated by users will appear here in real-time.</p>
                    </div>
                ) : (
                    <>
                        <div className="admin-table-container" style={{ overflowX: 'auto' }}>
                            <table className="admin-custom-table" style={{ minWidth: '920px' }}>
                                <thead>
                                    <tr>
                                        <th style={{ whiteSpace: 'nowrap' }}>Date & Time</th>
                                        <th>Customer</th>
                                        <th style={{ whiteSpace: 'nowrap' }}>Order / Ref ID</th>
                                        <th>Amount</th>
                                        <th style={{ whiteSpace: 'nowrap' }}>Gateway & Method</th>
                                        <th>Status</th>
                                        <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {payments.map((p) => (
                                        <tr key={p.payment_id}>
                                            <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                                                {new Date(p.created_at).toLocaleString()}
                                            </td>
                                            <td>
                                                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{p.customer_name}</div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.customer_email}</div>
                                                {p.customer_id && (
                                                    <div style={{ fontSize: '0.7rem', fontFamily: 'monospace', color: 'rgba(255,255,255,0.4)', marginTop: '2px' }}>
                                                        ID: {p.customer_id}
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary-color)', fontSize: '0.85rem' }}>
                                                    {p.payment_id}
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                                    {p.provider_payment_id ? `Provider: ${p.provider_payment_id}` : p.order_id}
                                                </div>
                                            </td>
                                            <td style={{ fontWeight: 800, fontSize: '0.95rem' }}>
                                                ₹{p.amount?.toLocaleString()}
                                            </td>
                                            <td>
                                                <span style={{ textTransform: 'uppercase', fontWeight: 800, fontSize: '0.75rem', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: '4px', marginRight: '6px' }}>
                                                    {p.gateway}
                                                </span>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                                    {p.payment_method}
                                                </span>
                                            </td>
                                            <td>
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                                    {getStatusChip(p.status)}
                                                    {((p.status || '').toLowerCase() === 'requires_action' || (p.status || '').toLowerCase() === 'pending') && (
                                                        <button
                                                            className="action-btn promote-btn"
                                                            onClick={() => onVerifyPayment && onVerifyPayment(p.payment_id)}
                                                            title="Re-verify & Sync status with PayU"
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                padding: '0.3rem 0.65rem',
                                                                fontSize: '0.75rem',
                                                                borderRadius: '20px'
                                                            }}
                                                        >
                                                            <MdRefresh size={15} /> Sync
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td style={{ textAlign: 'right', paddingRight: '1.5rem' }}>
                                                <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end' }}>
                                                    {p.raw_gateway_data ? (
                                                        <button
                                                            className="action-btn push-btn"
                                                            onClick={() => setSelectedRawData(p.raw_gateway_data)}
                                                            title="Inspect Gateway Payload"
                                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                                                        >
                                                            <MdCode size={16} /> Inspect
                                                        </button>
                                                    ) : (
                                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>N/A</span>
                                                    )}

                                                    {(p.status || '').toLowerCase() === 'success' && (
                                                        <button
                                                            className="action-btn demote-btn"
                                                            onClick={() => {
                                                                setRefundTarget({ paymentId: p.payment_id, amount: p.amount });
                                                                setRefundReason('Admin requested refund');
                                                            }}
                                                            title="Initiate Gateway Refund"
                                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                                                        >
                                                            <MdUndo size={14} /> Refund
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Bar */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                Showing {payments.length} of {total} records
                            </span>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    className="admin-sec-btn"
                                    disabled={page <= 1}
                                    onClick={() => onPageChange(page - 1)}
                                    style={{ padding: '0.35rem 0.85rem', fontSize: '0.85rem' }}
                                >
                                    Previous
                                </button>
                                <button
                                    className="admin-sec-btn"
                                    disabled={page * limit >= total}
                                    onClick={() => onPageChange(page + 1)}
                                    style={{ padding: '0.35rem 0.85rem', fontSize: '0.85rem' }}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Raw Gateway Data Modal */}
            {selectedRawData && (
                <div className="admin-modal-overlay" onClick={() => setSelectedRawData(null)}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
                        <div className="admin-modal-header">
                            <h2><MdCode size={24} color="var(--primary-color)" /> Gateway Payload Inspection</h2>
                            <button className="close-modal-btn" onClick={() => setSelectedRawData(null)}>&times;</button>
                        </div>
                        <div style={{ padding: '1rem 0' }}>
                            <pre style={{
                                background: '#1e293b',
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                                padding: '1.25rem',
                                borderRadius: '12px',
                                fontSize: '0.825rem',
                                fontFamily: 'Fira Code, Consolas, Monaco, monospace',
                                color: '#34d399',
                                overflow: 'auto',
                                maxHeight: '380px',
                                margin: 0,
                                boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.2)'
                            }}>
                                {JSON.stringify(selectedRawData, null, 2)}
                            </pre>
                        </div>
                        <div className="admin-modal-actions">
                            <button className="admin-primary-btn" onClick={() => setSelectedRawData(null)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Custom Refund Confirmation Modal */}
            {refundTarget && (
                <div className="admin-modal-overlay" onClick={() => setRefundTarget(null)}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
                        <div className="admin-modal-header">
                            <h2><MdUndo size={24} color="#ef4444" /> Initiate Gateway Refund</h2>
                            <button className="close-modal-btn" onClick={() => setRefundTarget(null)}>&times;</button>
                        </div>
                        <div style={{ padding: '1rem 0' }}>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                                Are you sure you want to process a refund for payment <strong style={{ color: 'var(--text-main, #0f172a)', fontFamily: 'monospace', background: 'rgba(0,0,0,0.05)', padding: '2px 6px', borderRadius: '4px' }}>{refundTarget.paymentId}</strong>?
                            </p>
                            
                            <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '0.85rem 1rem', borderRadius: '10px', marginBottom: '1.25rem' }}>
                                <div style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Refund Amount</div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#dc2626', marginTop: '2px' }}>₹{refundTarget.amount?.toLocaleString()}</div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Reason for Refund:</label>
                                <input
                                    type="text"
                                    className="admin-form-input"
                                    value={refundReason}
                                    onChange={(e) => setRefundReason(e.target.value)}
                                    placeholder="Enter reason for refund..."
                                    style={{ width: '100%', padding: '0.65rem 0.85rem', fontSize: '0.9rem', borderRadius: '8px' }}
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="admin-modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="admin-sec-btn" onClick={() => setRefundTarget(null)}>
                                Cancel
                            </button>
                            <button 
                                className="action-btn demote-btn" 
                                style={{ padding: '0.5rem 1.25rem', fontSize: '0.875rem' }}
                                onClick={() => {
                                    if (!refundReason.trim()) return;
                                    onRefundPayment && onRefundPayment(refundTarget.paymentId, refundTarget.amount, refundReason);
                                    setRefundTarget(null);
                                }}
                            >
                                Confirm & Submit Refund
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Connection Pool Benchmark Component */}
            <AdminPaymentBenchmark />
        </div>
    );
};

export default AdminPayments;
