import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { getProfile } from '../apis/profileApi';
import './Navbar.css';

const Navbar = ({ handleMenuClick }) => {
  const { isDark, toggleTheme } = useTheme();
  const [profileInitial, setProfileInitial] = useState('U');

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

  return (
    <>
      <div className="navbar">
        <div className="navbar-title">
          <span style={{ color: 'var(--primary-color)' }}>Paisaa</span>tracker
        </div>

        <div className="nav-profile-right">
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
