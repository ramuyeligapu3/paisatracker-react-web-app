import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { getProfile } from '../apis/profileApi';
import { FiBell } from 'react-icons/fi';
import api from '../apis/api';
import './Navbar.css';

const Navbar = ({ handleMenuClick }) => {
  const { isDark, toggleTheme } = useTheme();
  const [profileInitial, setProfileInitial] = useState('U');
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await getProfile();
        if (res.success && res.data) {
          const name = res.data.display_name || res.data.email || 'User';
          setProfileInitial(name.charAt(0).toUpperCase());
        }
      } catch (err) {
        // fail silently for nav
      }
    };
    fetchProfile();
  }, []);

  // Fetch unread notification count
  useEffect(() => {
    const fetchUnreadCount = async () => {
      try {
        const res = await api.get('/api/notifications', { skipGlobalLoader: true });
        if (res.data.success && res.data.data) {
          const unread = res.data.data.filter(n => !n.is_read).length;
          setUnreadCount(unread);
        }
      } catch (err) {
        // fail silently
      }
    };
    fetchUnreadCount();

    // Refresh count every 60s
    const interval = setInterval(fetchUnreadCount, 60000);
    return () => clearInterval(interval);
  }, [location.pathname]);

  return (
    <>
      <div className="navbar">
        <div className="navbar-title" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          <span style={{ color: 'var(--primary-color)' }}>Paisaa</span>tracker
        </div>

        <div className="nav-profile-right">
          {/* Notification Bell */}
          <div
            className={`navbar-icon-btn ${location.pathname === '/notifications' ? 'active' : ''}`}
            onClick={() => handleMenuClick('/notifications')}
            title="Notifications"
          >
            <FiBell size={20} />
            {unreadCount > 0 && (
              <span className="navbar-badge">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </div>

          {/* Theme toggle — hidden for now
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Light mode' : 'Dark mode'}
          >
            {isDark ? '☀️' : '🌙'}
          </button>
          */}

          <div
            className="navbar-profile-avatar"
            onClick={() => handleMenuClick('/settings')}
            title="Profile & Settings"
          >
            <span>{profileInitial}</span>
          </div>
        </div>
      </div>
    </>
  );
};

export default Navbar;
