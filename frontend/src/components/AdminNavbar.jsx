// frontend/src/components/AdminNavbar.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { 
    MdAdminPanelSettings, 
    MdArrowBack, 
    MdSecurity, 
    MdNotificationsActive 
} from 'react-icons/md';
import { useAuth } from '../context/AuthContext';
import './AdminNavbar.css';

const AdminNavbar = ({ onToggleMobileMenu }) => {
    const navigate = useNavigate();
    const { logout } = useAuth();

    return (
        <header className="admin-navbar">
            <div className="admin-navbar-brand" onClick={() => navigate('/admin')}>
                <MdAdminPanelSettings size={28} className="brand-logo" />
                <span className="brand-title">PaisaTracker <span className="brand-tag">SuperAdmin</span></span>
            </div>

            <div className="admin-navbar-actions">
                <div className="security-status-badge">
                    <MdSecurity size={16} />
                    <span>Protected Node</span>
                </div>

                <button 
                    className="exit-to-user-btn" 
                    onClick={() => navigate('/')}
                    title="Return to Main Application"
                >
                    <MdArrowBack size={18} />
                    <span>User Workspace</span>
                </button>
            </div>
        </header>
    );
};

export default AdminNavbar;
