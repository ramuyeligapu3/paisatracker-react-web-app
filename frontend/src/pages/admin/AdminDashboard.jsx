import React, { useEffect, useState } from 'react';
import { MdAdminPanelSettings, MdNotificationsActive } from "react-icons/md";
import api from '../../apis/api';
import './AdminDashboard.css';
import Toast from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';

const AdminDashboard = () => {
    const { user: currentUserId } = useAuth();
    const [stats, setStats] = useState(null);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
    
    // Notification Modal States
    const [showModal, setShowModal] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [notificationTitle, setNotificationTitle] = useState('');
    const [notificationBody, setNotificationBody] = useState('');
    const [sending, setSending] = useState(false);

    const [apkUrlInput, setApkUrlInput] = useState('');
    const [savingApkUrl, setSavingApkUrl] = useState(false);
    const [uploadingApk, setUploadingApk] = useState(false);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type }), 3000);
    };

    const fetchUsers = async (page = 1) => {
        try {
            const res = await api.get(`/admin/users?page=${page}&limit=10`);
            if (res.data.success) {
                setUsers(res.data.data.users);
                setTotalPages(res.data.data.totalPages);
                setCurrentPage(res.data.data.page);
            }
        } catch (err) {
            showToast('Failed to load users', 'error');
        }
    };

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const res = await api.get('/admin/stats');
                if (res.data.success) setStats(res.data.data);
            } catch (err) {
                console.error('Failed to load stats:', err);
            }
        };

        const fetchApkUrl = async () => {
            try {
                const res = await api.get('/auth/apk-url');
                if (res.data.success && res.data.apk_url) {
                    setApkUrlInput(res.data.apk_url);
                }
            } catch (err) {
                console.error('Failed to load APK URL:', err);
            }
        };

        const init = async () => {
            setLoading(true);
            await Promise.all([fetchStats(), fetchUsers(1), fetchApkUrl()]);
            setLoading(false);
        };
        init();
    }, []);

    const handleSaveApkUrl = async () => {
        if (!apkUrlInput.trim()) {
            showToast('APK URL cannot be empty', 'error');
            return;
        }
        setSavingApkUrl(true);
        try {
            const res = await api.post('/admin/apk-url', { apkUrl: apkUrlInput.trim() });
            if (res.data.success) {
                showToast('APK Build URL updated successfully!');
            } else {
                showToast(res.data.message || 'Failed to update URL', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error updating URL', 'error');
        } finally {
            setSavingApkUrl(false);
        }
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!file.name.endsWith('.apk')) {
            showToast('Please select a valid .apk file', 'error');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        setUploadingApk(true);
        try {
            const res = await api.post('/admin/upload-apk', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            if (res.data.success) {
                const newUrl = res.data.data.apkUrl;
                setApkUrlInput(newUrl);
                showToast('APK file uploaded and hosted successfully!');
            } else {
                showToast(res.data.message || 'Upload failed', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error uploading file', 'error');
        } finally {
            setUploadingApk(false);
        }
    };

    const handlePageChange = async (newPage) => {
        if (newPage < 1 || newPage > totalPages) return;
        setLoading(true);
        await fetchUsers(newPage);
        setLoading(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handlePromote = async (userId) => {
        try {
            const res = await api.post(`/admin/promote/${userId}`);
            if (res.data.success) {
                showToast(res.data.message);
                setUsers(users.map(u => u.id === userId ? { ...u, role: 'admin' } : u));
            }
        } catch (err) {
            showToast('Promotion failed', 'error');
        }
    };

    const handleDemote = async (userId) => {
        try {
            const res = await api.post(`/admin/demote/${userId}`);
            if (res.data.success) {
                showToast(res.data.message);
                setUsers(users.map(u => u.id === userId ? { ...u, role: 'user' } : u));
            }
        } catch (err) {
            showToast('Demotion failed', 'error');
        }
    };

    const handleOpenModal = (userObj) => {
        setSelectedUser(userObj);
        setNotificationTitle('');
        setNotificationBody('');
        setShowModal(true);
    };

    const handleSendPush = async (e) => {
        e.preventDefault();
        if (!notificationTitle.trim() || !notificationBody.trim()) {
            showToast('Please fill out all fields', 'error');
            return;
        }
        setSending(true);
        try {
            const res = await api.post('/admin/send-push', {
                userId: selectedUser.id,
                title: notificationTitle.trim(),
                body: notificationBody.trim()
            });
            if (res.data.success) {
                showToast('Push notification sent successfully!');
                setShowModal(false);
            } else {
                showToast(res.data.message || 'Failed to send notification', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error sending notification', 'error');
        } finally {
            setSending(false);
        }
    };

    if (loading) return <div className="admin-loading">Loading Management Console...</div>;

    return (
        <div className="admin-container">
            <header className="admin-header">
                <h1><MdAdminPanelSettings size={40} color="var(--primary-color)" style={{ verticalAlign: 'middle', marginRight: '8px' }} /> Admin Command Center</h1>
                <p>System-wide overview and management</p>
                <button className="broadcast-btn" onClick={() => handleOpenModal({ id: 'all', email: 'All Users (Broadcast)' })}>
                    <MdNotificationsActive size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> Broadcast Alert
                </button>
            </header>

            <section className="admin-stats-grid">
                <div className="admin-stat-card">
                    <h3>Total Users</h3>
                    <p className="stat-value">{stats?.totalUsers || 0}</p>
                </div>
                <div className="admin-stat-card">
                    <h3>Total Transactions</h3>
                    <p className="stat-value">{stats?.totalTransactions || 0}</p>
                </div>
                <div className="admin-stat-card">
                    <h3>Total Volume</h3>
                    <p className="stat-value">₹{stats?.totalVolume?.toLocaleString() || 0}</p>
                </div>
            </section>

            <section className="admin-settings-section">
                <h2>App Settings</h2>
                <div className="admin-setting-card">
                    <h3>Expo Dev APK Build URL / Direct File Upload</h3>
                    <p className="setting-desc">You can directly upload your built `.apk` file below to host it on the server, or paste an external EAS build URL.</p>
                    <div className="apk-url-input-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '15px', alignItems: 'stretch' }}>
                        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                            <input
                                type="text"
                                placeholder="https://expo.dev/artifacts/eas/..."
                                value={apkUrlInput}
                                onChange={(e) => setApkUrlInput(e.target.value)}
                                className="apk-url-input"
                                style={{ flex: 1, margin: 0 }}
                            />
                            <button className="save-apk-url-btn" onClick={handleSaveApkUrl} disabled={savingApkUrl}>
                                {savingApkUrl ? 'Saving...' : 'Save URL'}
                            </button>
                        </div>
                        
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <label className="save-apk-url-btn" style={{
                                backgroundColor: 'var(--primary-color)',
                                color: 'white',
                                padding: '10px 20px',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                fontSize: '0.95rem',
                                fontWeight: '600',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px',
                                width: 'auto',
                                opacity: uploadingApk ? 0.7 : 1
                            }}>
                                <input
                                    type="file"
                                    accept=".apk"
                                    onChange={handleFileChange}
                                    style={{ display: 'none' }}
                                    disabled={uploadingApk}
                                />
                                {uploadingApk ? 'Uploading...' : 'Upload Direct APK File'}
                            </label>
                            {uploadingApk && <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Uploading APK file to server static folder...</span>}
                        </div>
                    </div>
                </div>
            </section>

            <section className="admin-users-section">
                <h2>User Management</h2>
                <div className="admin-table-wrapper">
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th>Email</th>
                                <th>Display Name</th>
                                <th>Role</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map(u => (
                                <tr key={u.id}>
                                    <td>{u.email}</td>
                                    <td>{u.displayName || '-'}</td>
                                    <td>
                                        <span className={`role-badge ${u.role}`}>
                                            {u.role}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="action-button-group">
                                            {u.role !== 'admin' ? (
                                                <button
                                                    className="promote-btn"
                                                    onClick={() => handlePromote(u.id)}
                                                >
                                                    Make Admin
                                                </button>
                                            ) : (
                                                u.id !== currentUserId && (
                                                    <button
                                                        className="demote-btn"
                                                        onClick={() => handleDemote(u.id)}
                                                    >
                                                        Mark as User
                                                    </button>
                                                )
                                            )}
                                            <button
                                                className="send-push-btn"
                                                onClick={() => handleOpenModal({ id: u.id, email: u.email })}
                                            >
                                                Send Push
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {totalPages > 1 && (
                    <div className="admin-pagination">
                        <button
                            disabled={currentPage === 1}
                            onClick={() => handlePageChange(currentPage - 1)}
                            className="page-btn"
                        >
                            Previous
                        </button>
                        <span className="page-info">
                            Page {currentPage} of {totalPages}
                        </span>
                        <button
                            disabled={currentPage === totalPages}
                            onClick={() => handlePageChange(currentPage + 1)}
                            className="page-btn"
                        >
                            Next
                        </button>
                    </div>
                )}
            </section>

            <Toast show={toast.show} message={toast.message} type={toast.type} />

            {showModal && (
                <div className="admin-modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdNotificationsActive size={24} color="var(--primary-color)" style={{ verticalAlign: 'middle', marginRight: '8px' }} />
                                Send Push Notification
                            </h2>
                            <button className="close-modal-btn" onClick={() => setShowModal(false)}>&times;</button>
                        </div>
                        <form onSubmit={handleSendPush} className="admin-modal-form">
                            <div className="form-group">
                                <label>Recipient</label>
                                <select 
                                    value={selectedUser?.id || ''} 
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        if (val === 'all') {
                                            setSelectedUser({ id: 'all', email: 'All Users (Broadcast)' });
                                        } else {
                                            const foundUser = users.find(u => u.id === val);
                                            if (foundUser) {
                                                setSelectedUser({ id: foundUser.id, email: foundUser.email });
                                            }
                                        }
                                    }}
                                    className="recipient-select"
                                >
                                    <option value="all">All Users (Broadcast)</option>
                                    {users.map(u => (
                                        <option key={u.id} value={u.id}>
                                            {u.email} {u.displayName ? `(${u.displayName})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Notification Title</label>
                                <input 
                                    type="text" 
                                    placeholder="Enter alert title..." 
                                    value={notificationTitle} 
                                    onChange={(e) => setNotificationTitle(e.target.value)} 
                                    required 
                                />
                            </div>
                            <div className="form-group">
                                <label>Notification Body</label>
                                <textarea 
                                    placeholder="Enter message body..." 
                                    value={notificationBody} 
                                    onChange={(e) => setNotificationBody(e.target.value)} 
                                    rows="4"
                                    required 
                                />
                            </div>
                            <div className="admin-modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowModal(false)}>Cancel</button>
                                <button type="submit" className="submit-btn" disabled={sending}>
                                    {sending ? 'Sending...' : 'Send Notification'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDashboard;
