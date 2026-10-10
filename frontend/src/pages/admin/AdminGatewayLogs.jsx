// frontend/src/pages/admin/AdminGatewayLogs.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { 
  MdRefresh, MdSearch, MdFilterList, MdCode, 
  MdCheckCircle, MdError, MdCloudQueue, MdArrowBack, MdArrowForward, MdClear
} from 'react-icons/md';
import { getAdminGatewayLogs } from '../../apis/adminApi';

const AdminGatewayLogs = () => {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Filters state
  const [logKind, setLogKind] = useState('webhook'); // 'webhook' | 'api' | 'all'
  const [search, setSearch] = useState('');
  const [gateway, setGateway] = useState('all');
  const [eventType, setEventType] = useState('all');
  const [eventStatus, setEventStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Selected payload for modal
  const [selectedLog, setSelectedLog] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminGatewayLogs({
        page,
        limit: 15,
        logKind,
        search: search.trim() || undefined,
        gateway: gateway !== 'all' ? gateway : undefined,
        eventType: eventType !== 'all' ? eventType : undefined,
        eventStatus: eventStatus !== 'all' ? eventStatus : undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });

      if (res.success && res.data) {
        setLogs(res.data.logs || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.pages || 1);
      }
    } catch (err) {
      console.error('Failed to fetch gateway logs:', err);
    } finally {
      setLoading(false);
    }
  }, [page, logKind, search, gateway, eventType, eventStatus, dateFrom, dateTo]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleResetFilters = () => {
    setSearch('');
    setGateway('all');
    setEventType('all');
    setEventStatus('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const getStatusBadge = (status) => {
    const s = String(status || '').toLowerCase();
    if (s.includes('success') || s.includes('processed') || s === '200') {
      return <span className="status-badge success"><MdCheckCircle /> {status}</span>;
    }
    if (s.includes('fail') || s.includes('error') || s.includes('500') || s.includes('400') || s.includes('reject')) {
      return <span className="status-badge failure"><MdError /> {status}</span>;
    }
    return <span className="status-badge pending"><MdCloudQueue /> {status || 'Info'}</span>;
  };

  const getGatewayBadge = (gw) => {
    const g = String(gw || '').toLowerCase();
    if (g === 'razorpay') {
      return <span className="gateway-badge razorpay">Razorpay</span>;
    }
    if (g === 'payu') {
      return <span className="gateway-badge payu">PayU</span>;
    }
    return <span className="gateway-badge default">{gw || 'System'}</span>;
  };

  return (
    <div className="admin-panel-card">
      <div className="admin-header-flex" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2>Gateway Telemetry & Logs</h2>
          <p className="admin-subtitle">
            Real-time audit log of all inbound webhooks, callbacks, and outbound HTTP gateway requests.
          </p>
        </div>
        <button 
          className="admin-sec-btn flex-center gap-2" 
          onClick={() => fetchLogs()} 
          disabled={loading}
        >
          <MdRefresh className={loading ? 'spin' : ''} /> {loading ? 'Refreshing...' : 'Refresh Logs'}
        </button>
      </div>

      {/* Log Type Toggle Sub-Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginTop: '16px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px' }}>
        <button 
          className={`admin-sec-btn ${logKind === 'webhook' ? 'active-tab-btn' : ''}`}
          style={{ background: logKind === 'webhook' ? 'rgba(56, 189, 248, 0.15)' : undefined, color: logKind === 'webhook' ? '#38bdf8' : undefined, borderColor: logKind === 'webhook' ? '#38bdf8' : undefined }}
          onClick={() => { setLogKind('webhook'); setPage(1); }}
        >
          📥 Inbound Webhooks & Callbacks
        </button>
        <button 
          className={`admin-sec-btn ${logKind === 'api' ? 'active-tab-btn' : ''}`}
          style={{ background: logKind === 'api' ? 'rgba(168, 85, 247, 0.15)' : undefined, color: logKind === 'api' ? '#c084fc' : undefined, borderColor: logKind === 'api' ? '#c084fc' : undefined }}
          onClick={() => { setLogKind('api'); setPage(1); }}
        >
          🌐 Outbound Gateway API Calls
        </button>
        <button 
          className={`admin-sec-btn ${logKind === 'all' ? 'active-tab-btn' : ''}`}
          style={{ background: logKind === 'all' ? 'rgba(255, 255, 255, 0.15)' : undefined, color: logKind === 'all' ? '#ffffff' : undefined, borderColor: logKind === 'all' ? 'rgba(255,255,255,0.3)' : undefined }}
          onClick={() => { setLogKind('all'); setPage(1); }}
        >
          📋 All Telemetry (Combined)
        </button>
      </div>

      {/* Filter Controls Bar */}
      <div className="admin-filters-bar" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginTop: '20px', marginBottom: '20px' }}>
        <div>
          <label className="admin-field-label">Search</label>

          <div style={{ position: 'relative' }}>
            <MdSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#8899ac' }} />
            <input 
              type="text" 
              className="admin-form-input" 
              style={{ paddingLeft: '32px' }}
              placeholder="Payment ID / Type..." 
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
        </div>

        <div>
          <label className="admin-field-label">Gateway</label>
          <select 
            className="admin-form-input" 
            value={gateway} 
            onChange={(e) => { setGateway(e.target.value); setPage(1); }}
          >
            <option value="all">All Gateways</option>
            <option value="payu">PayU</option>
            <option value="razorpay">Razorpay</option>
          </select>
        </div>

        <div>
          <label className="admin-field-label">Log Category</label>
          <select 
            className="admin-form-input" 
            value={eventType} 
            onChange={(e) => { setEventType(e.target.value); setPage(1); }}
          >
            <option value="all">All Event Types</option>
            <option value="http">Outbound API Requests</option>
            <option value="payu.payment">PayU Webhooks</option>
            <option value="payment.captured">Razorpay Payment Captured</option>
            <option value="payment.failed">Razorpay Payment Failed</option>
          </select>
        </div>

        <div>
          <label className="admin-field-label">Status</label>
          <select 
            className="admin-form-input" 
            value={eventStatus} 
            onChange={(e) => { setEventStatus(e.target.value); setPage(1); }}
          >
            <option value="all">All Statuses</option>
            <option value="processed">Processed / Success</option>
            <option value="200">HTTP 200 OK</option>
            <option value="failed">Failed / Rejected</option>
            <option value="ignored">Ignored / Unmatched</option>
          </select>
        </div>

        <div>
          <label className="admin-field-label">Date From</label>
          <input 
            type="date" 
            className="admin-form-input" 
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
          />
        </div>

        <div>
          <label className="admin-field-label">Date To</label>
          <input 
            type="date" 
            className="admin-form-input" 
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button 
            className="admin-sec-btn flex-center gap-1" 
            style={{ width: '100%', height: '42px' }}
            onClick={handleResetFilters}
          >
            <MdClear /> Clear Filters
          </button>
        </div>
      </div>

      {/* Logs Table */}
      <div className="admin-table-container">
        <table className="admin-custom-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Gateway</th>
              <th>Event Type</th>
              <th>Payment ID</th>
              <th>Status</th>
              <th>Sig Valid</th>
              <th>Payload</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '32px' }}>
                  <div className="admin-spinner" style={{ margin: '0 auto' }}></div>
                  <p style={{ marginTop: '12px', color: '#8899ac' }}>Loading gateway logs...</p>
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '32px', color: '#8899ac' }}>
                  <MdFilterList style={{ fontSize: '32px', marginBottom: '8px' }} />
                  <p>No gateway logs found matching selected filters.</p>
                </td>
              </tr>
            ) : (
              logs.map((logItem) => (
                <tr key={logItem.id}>
                  <td style={{ fontSize: '13px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                    {logItem.created_at ? new Date(logItem.created_at).toLocaleString() : 'N/A'}
                  </td>
                  <td>{getGatewayBadge(logItem.gateway)}</td>
                  <td>
                    <code style={{ fontSize: '12px', background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: '4px' }}>
                      {logItem.event_type}
                    </code>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '13px' }}>
                    {logItem.payment_id || '—'}
                  </td>
                  <td>{getStatusBadge(logItem.event_status)}</td>
                  <td>
                    {logItem.signature_valid ? (
                      <span style={{ color: '#10b981', fontSize: '12px', fontWeight: 600 }}>✓ Verified</span>
                    ) : (
                      <span style={{ color: '#ef4444', fontSize: '12px', fontWeight: 600 }}>✕ Failed</span>
                    )}
                  </td>
                  <td>
                    <button 
                      className="admin-sec-btn flex-center gap-1" 
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      onClick={() => setSelectedLog(logItem)}
                    >
                      <MdCode /> View JSON
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {!loading && totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
          <p style={{ fontSize: '13px', color: '#8899ac' }}>
            Showing Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total log entries)
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              className="admin-sec-btn flex-center gap-1"
              disabled={page <= 1} 
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
            >
              <MdArrowBack /> Previous
            </button>
            <button 
              className="admin-sec-btn flex-center gap-1"
              disabled={page >= totalPages} 
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
            >
              Next <MdArrowForward />
            </button>
          </div>
        </div>
      )}

      {/* Payload Modal */}
      {selectedLog && (
        <div className="admin-modal-overlay" onClick={() => setSelectedLog(null)}>
          <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px' }}>
            <div className="admin-modal-header">
              <h3>Gateway Payload Details</h3>
              <button className="admin-close-btn" onClick={() => setSelectedLog(null)}>×</button>
            </div>
            <div style={{ padding: '16px 0', fontSize: '13px', display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
              <div><strong>Gateway:</strong> {selectedLog.gateway.toUpperCase()}</div>
              <div><strong>Event:</strong> {selectedLog.event_type}</div>
              <div><strong>Payment ID:</strong> {selectedLog.payment_id}</div>
              <div><strong>Status:</strong> {selectedLog.event_status}</div>
              <div><strong>Created:</strong> {new Date(selectedLog.created_at).toLocaleString()}</div>
            </div>
            <div style={{ background: '#0a0e1a', borderRadius: '8px', padding: '14px', border: '1px solid rgba(255,255,255,0.1)', maxHeight: '360px', overflowY: 'auto' }}>
              <pre style={{ margin: 0, color: '#38bdf8', fontFamily: 'monospace', fontSize: '12px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {JSON.stringify(selectedLog.payload, null, 2)}
              </pre>
            </div>
            <div className="admin-modal-actions" style={{ marginTop: '16px' }}>
              <button 
                className="admin-sec-btn"
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(selectedLog.payload, null, 2));
                  alert('Payload copied to clipboard!');
                }}
              >
                Copy JSON
              </button>
              <button className="admin-primary-btn" onClick={() => setSelectedLog(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminGatewayLogs;
