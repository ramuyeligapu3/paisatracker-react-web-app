// frontend/src/layout/AdminLayout.jsx
import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
    MdAdminPanelSettings,
    MdDashboard,
    MdPeople,
    MdSettings,
    MdCampaign,
    MdArrowBack,
    MdMenu,
    MdClose,
    MdNotificationsNone,
    MdSecurity,
    MdPayment,
    MdExtension,
    MdCardMembership,
    MdListAlt,
    MdViewCarousel
} from 'react-icons/md';
import AdminNavbar from '../components/AdminNavbar';
import './AdminLayout.css';

const AdminLayout = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    const toggleSidebar = () => setCollapsed(!collapsed);
    const toggleMobileMenu = () => setMobileOpen(!mobileOpen);

    const navItems = [
        { path: '/admin', label: 'Dashboard', icon: MdDashboard },
        { path: '/admin/users', label: 'User Directory', icon: MdPeople },
        { path: '/admin/plans', label: 'Plans & Tiers', icon: MdCardMembership },
        { path: '/admin/banners', label: 'Banners', icon: MdViewCarousel },
        { path: '/admin/payments', label: 'Payment Ledger', icon: MdPayment },
        { path: '/admin/gateway-logs', label: 'Gateway Logs', icon: MdListAlt },
        { path: '/admin/integrations', label: 'Integration', icon: MdExtension },
        { path: '/admin/apk', label: 'App Releases', icon: MdSettings },
        { path: '/admin/broadcast', label: 'Push Broadcast', icon: MdCampaign },
        { path: '/admin/security', label: '2FA Security', icon: MdSecurity },
    ];

    return (
        <div className="admin-layout-root">
            {/* ── Sidebar Navigation ──────────────────────────────────── */}
            <aside className={`admin-layout-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
                <div className="admin-sidebar-top">
                    <div className="admin-brand" onClick={() => navigate('/admin')}>
                        <MdAdminPanelSettings size={30} className="brand-icon" />
                        {!collapsed && <span className="brand-text">PaisaTracker <small className="badge">Admin</small></span>}
                    </div>
                    <button className="collapse-btn desktop-only" onClick={toggleSidebar} title={collapsed ? "Expand" : "Collapse"}>
                        {collapsed ? <MdMenu size={20} /> : <MdClose size={20} />}
                    </button>
                    <button className="collapse-btn mobile-only" onClick={toggleMobileMenu}>
                        <MdClose size={22} />
                    </button>
                </div>

                <div className="admin-sidebar-profile">
                    <div className="avatar-circle">SA</div>
                    {!collapsed && (
                        <div className="profile-details">
                            <span className="profile-name">Super Admin</span>
                            <span className="profile-status"><span className="dot" /> Active Session</span>
                        </div>
                    )}
                </div>

                <nav className="admin-nav-menu">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path || (item.path === '/admin' && location.pathname === '/admin');
                        return (
                            <button
                                key={item.path}
                                className={`admin-nav-item ${isActive ? 'active' : ''}`}
                                onClick={() => {
                                    navigate(item.path);
                                    setMobileOpen(false);
                                }}
                            >
                                <Icon size={22} />
                                {!collapsed && <span>{item.label}</span>}
                            </button>
                        );
                    })}
                </nav>

                <div className="admin-sidebar-bottom">
                    <button className="exit-app-btn" onClick={() => navigate('/')}>
                        <MdArrowBack size={20} />
                        {!collapsed && <span>User Workspace</span>}
                    </button>
                </div>
            </aside>

            {/* Mobile backdrop */}
            {mobileOpen && <div className="admin-sidebar-backdrop" onClick={() => setMobileOpen(false)} />}

            {/* ── Main Layout Body ───────────────────────────────────── */}
            <div className="admin-layout-main">
                <AdminNavbar onToggleMobileMenu={toggleMobileMenu} />

                <main className="admin-layout-content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
};

export default AdminLayout;
