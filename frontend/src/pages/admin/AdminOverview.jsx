// frontend/src/pages/admin/AdminOverview.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MdGroup, MdReceiptLong, MdTrendingUp, MdSecurity, MdSettings, MdVpnKey } from 'react-icons/md';

const AdminOverview = ({ stats, users, integrations }) => {
    const navigate = useNavigate();
    return (
        <div className="tab-pane fade-in">
            {/* Key Stats Cards */}
            <div className="stats-cards-grid">
                <div className="admin-metric-card primary-gradient">
                    <div className="metric-icon-wrap">
                        <MdGroup size={26} />
                    </div>
                    <div className="metric-details">
                        <span className="metric-label">Total Users</span>
                        <h2 className="metric-val">{stats?.totalUsers || 0}</h2>
                        <span className="metric-sub">Registered Accounts</span>
                    </div>
                </div>

                <div className="admin-metric-card success-gradient">
                    <div className="metric-icon-wrap">
                        <MdReceiptLong size={26} />
                    </div>
                    <div className="metric-details">
                        <span className="metric-label">Transactions</span>
                        <h2 className="metric-val">{stats?.totalTransactions || 0}</h2>
                        <span className="metric-sub">Recorded Entries</span>
                    </div>
                </div>

                <div className="admin-metric-card accent-gradient">
                    <div className="metric-icon-wrap">
                        <MdTrendingUp size={26} />
                    </div>
                    <div className="metric-details">
                        <span className="metric-label">Total Volume</span>
                        <h2 className="metric-val">₹{stats?.totalVolume?.toLocaleString() || 0}</h2>
                        <span className="metric-sub">System-wide Flow</span>
                    </div>
                </div>
            </div>

            {/* System Health & Quick Controls */}
            <div className="overview-sections-grid">
                <div className="admin-panel-card">
                    <div className="panel-card-header">
                        <h3><MdSecurity size={20} color="var(--primary-color)" /> System Status & Security</h3>
                    </div>
                    <div className="system-health-list">
                        <div className="health-item">
                            <span className="health-label">API Gateway Status</span>
                            <span className="status-chip operational">Operational</span>
                        </div>
                        <div className="health-item">
                            <span className="health-label">Database Engine</span>
                            <span className="status-chip operational">Connected</span>
                        </div>
                        <div className="health-item" style={{ cursor: 'pointer' }} onClick={() => navigate('/admin/security')}>
                            <span className="health-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <MdVpnKey size={16} color="var(--primary-color)" /> Authenticator 2FA
                            </span>
                            <span className="status-chip active-link">Configure 2FA &rarr;</span>
                        </div>
                        {Object.entries(integrations).map(([pKey, item]) => (
                            <div className="health-item" key={pKey}>
                                <span className="health-label" style={{ textTransform: 'capitalize' }}>{pKey.replace('_', ' ')} Gateway</span>
                                <span className={`status-chip ${item.enabled ? 'operational' : 'inactive'}`}>
                                    {item.enabled ? `Active (${(item.environment || 'sandbox').toUpperCase()})` : 'Disabled'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="admin-panel-card">
                    <div className="panel-card-header">
                        <h3><MdSettings size={20} color="var(--primary-color)" /> System Quick Info</h3>
                    </div>
                    <div className="system-health-list">
                        <div className="health-item">
                            <span className="health-label">Environment</span>
                            <span className="status-chip operational">Production API</span>
                        </div>
                        <div className="health-item">
                            <span className="health-label">Total User Count</span>
                            <span className="status-chip active-link">{users.length} Users</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminOverview;
