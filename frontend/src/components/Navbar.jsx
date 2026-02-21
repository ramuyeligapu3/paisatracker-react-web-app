// frontend/src/components/Navbar.jsx
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import './Navbar.css';

const Navbar = ({ sidebarOpen, toggleSidebar, handleMenuClick }) => {
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const { role } = useAuth();

  const menuItems = [
    { label: 'Dashboard', link: '/', icon: '🏠' },
    { label: 'Transactions', link: '/transactions', icon: '💰' },
    { label: 'Settings', link: '/settings', icon: '⚙️' },
  ];

  if (role === 'admin') {
    menuItems.push({ label: 'Admin', link: '/admin', icon: '👑' });
  }

  menuItems.push({ label: 'Logout', link: '/logout', icon: '🚪' });

  return (
    <>
      <div className="navbar">
        <div className="hamburger" onClick={toggleSidebar}>
          <div className="bar"></div>
          <div className="bar"></div>
          <div className="bar"></div>
        </div>
        <div className="navbar-title">Paisaatracker</div>

        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={isDark ? 'Light mode' : 'Dark mode'}
        >
          {isDark ? '☀️' : '🌙'}
        </button>

        <div className="nav-links">
          {menuItems.map((item) => (
            <a
              key={item.label}
              href={item.link}
              className={`nav-link ${location.pathname === item.link ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                handleMenuClick(item.link);
              }}
            >
              <span style={{ fontSize: '1.2rem' }}>{item.icon}</span>
              {item.label}
            </a>
          ))}
        </div>
      </div>

      {/* Sidebar for mobile */}
      {sidebarOpen && <div className="overlay" onClick={toggleSidebar} />}
      <div className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <ul>
          {menuItems.map((item) => (
            <li key={item.label}>
              <a
                href={item.link}
                className={location.pathname === item.link ? 'active' : ''}
                onClick={(e) => {
                  e.preventDefault();
                  handleMenuClick(item.link);
                }}
              >
                <span style={{ fontSize: '1.2rem' }}>{item.icon}</span>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};

export default Navbar;
