// frontend/src/pages/admin/AdminUsers.jsx
import React, { useState } from 'react';
import { MdSearch } from 'react-icons/md';

const AdminUsers = ({ 
    users, 
    currentUserId, 
    currentPage, 
    totalPages, 
    onPageChange, 
    onPromote, 
    onDemote, 
    onOpenModal 
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');

    const filteredUsers = users.filter(u => {
        const matchesSearch = (u.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                              (u.displayName || '').toLowerCase().includes(searchQuery.toLowerCase());
        const matchesRole = roleFilter === 'all' || u.role === roleFilter;
        return matchesSearch && matchesRole;
    });

    return (
        <div className="tab-pane fade-in">
            <div className="table-controls-bar">
                <div className="search-box-wrapper">
                    <MdSearch size={20} className="search-icon" />
                    <input 
                        type="text" 
                        placeholder="Search by email or name..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="admin-search-input"
                    />
                </div>
                <div className="filter-box-wrapper">
                    <select 
                        value={roleFilter} 
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="role-filter-select"
                    >
                        <option value="all">All Roles</option>
                        <option value="super_admin">Super Admins Only</option>
                        <option value="user">Regular Users Only</option>
                    </select>
                </div>
            </div>

            <div className="admin-table-container">
                <table className="admin-custom-table">
                    <thead>
                        <tr>
                            <th>Email</th>
                            <th>Display Name</th>
                            <th>Role</th>
                            <th>Joined</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredUsers.length === 0 ? (
                            <tr>
                                <td colSpan="5" className="empty-table-cell">
                                    No matching users found.
                                </td>
                            </tr>
                        ) : (
                            filteredUsers.map(u => (
                                <tr key={u.id}>
                                    <td className="user-email-cell">{u.email}</td>
                                    <td>{u.displayName || '-'}</td>
                                    <td>
                                        <span className={`role-badge ${u.role}`}>
                                            {u.role}
                                        </span>
                                    </td>
                                    <td>{u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent'}</td>
                                    <td>
                                        <div className="table-actions-group">
                                            {u.role !== 'super_admin' ? (
                                                <button
                                                    className="action-btn promote-btn"
                                                    onClick={() => onPromote(u.id)}
                                                >
                                                    Make Super Admin
                                                </button>
                                            ) : (
                                                u.id !== currentUserId && (
                                                    <button
                                                        className="action-btn demote-btn"
                                                        onClick={() => onDemote(u.id)}
                                                    >
                                                        Mark as User
                                                    </button>
                                                )
                                            )}
                                            <button
                                                className="action-btn push-btn"
                                                onClick={() => onOpenModal({ id: u.id, email: u.email })}
                                            >
                                                Send Alert
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {totalPages > 1 && (
                <div className="admin-pagination-wrapper">
                    <button
                        disabled={currentPage === 1}
                        onClick={() => onPageChange(currentPage - 1)}
                        className="pagination-btn"
                    >
                        Previous
                    </button>
                    <span className="pagination-text">
                        Page {currentPage} of {totalPages}
                    </span>
                    <button
                        disabled={currentPage === totalPages}
                        onClick={() => onPageChange(currentPage + 1)}
                        className="pagination-btn"
                    >
                        Next
                    </button>
                </div>
            )}
        </div>
    );
};

export default AdminUsers;
