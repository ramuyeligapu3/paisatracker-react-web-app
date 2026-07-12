// frontend/src/layout/Layout.jsx
import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import BottomNav from '../components/BottomNav';
import Footer from '../components/Footer';
import { FiMessageCircle } from 'react-icons/fi';
import './Layout.css';

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    // Close sidebar if resizing larger than mobile
    if (windowWidth >= 768) setSidebarOpen(false);
    return () => window.removeEventListener('resize', handleResize);
  }, [windowWidth]);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);

  const handleMenuClick = (link) => {
    navigate(link);
    if (windowWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const isOnChatPage = location.pathname === '/ai-chat';

  return (
    <div className="container" style={{ paddingBottom: '80px' }}>
      <Navbar
        handleMenuClick={handleMenuClick}
      />

      <main className="main-content">
        <Outlet />
      </main>

      <Footer />
      <BottomNav />

      {/* Floating AI Chat Button */}
      {!isOnChatPage && (
        <div
          className="floating-chat-fab"
          onClick={() => navigate('/ai-chat')}
          title="Chat with Paisa AI"
        >
          <FiMessageCircle size={24} />
          <span className="fab-pulse" />
        </div>
      )}
    </div>
  );
};

export default Layout;
