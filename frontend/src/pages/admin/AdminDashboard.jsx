import React, { useEffect, useState } from 'react';
import { MdAdminPanelSettings } from "react-icons/md";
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

        const init = async () => {
            setLoading(true);
            await Promise.all([fetchStats(), fetchUsers(1)]);
            setLoading(false);
        };
        init();
    }, []);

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

    if (loading) return <div className="admin-loading">Loading Management Console...</div>;

    return (
        <div className="admin-container">
            <header className="admin-header">
                <h1><MdAdminPanelSettings size={40} color="var(--primary-color)" style={{ verticalAlign: 'middle', marginRight: '8px' }} /> Admin Command Center</h1>
                <p>System-wide overview and management</p>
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
        </div>
    );
};

export default AdminDashboard;
