import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getNotifications, markAsRead, deleteNotification } from '../apis/notificationApi';
import {
  FiBell, FiCheckCircle, FiTrash2, FiChevronRight,
  FiShield, FiTarget, FiZap, FiAlertTriangle,
  FiDollarSign, FiTrendingUp, FiBarChart2, FiInfo
} from 'react-icons/fi';
import { toast } from 'react-toastify';
import './NotificationsPage.css';

// Dynamic notification icon & color mapping based on title keywords
const getNotificationMeta = (item) => {
  const titleLower = item.title?.toLowerCase() || '';

  if (titleLower.includes('income') || titleLower.includes('credited') || titleLower.includes('received')) {
    return { Icon: FiDollarSign, color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' };
  }
  if (titleLower.includes('expense') || titleLower.includes('spent') || titleLower.includes('logged') || titleLower.includes('debited')) {
    return { Icon: FiTrendingUp, color: '#E88D67', bg: 'rgba(232, 141, 103, 0.08)' };
  }
  if (titleLower.includes('budget') || titleLower.includes('limit')) {
    return { Icon: FiAlertTriangle, color: '#E27D60', bg: 'rgba(226, 125, 96, 0.08)' };
  }
  if (titleLower.includes('insight') || titleLower.includes('ai')) {
    return { Icon: FiZap, color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' };
  }
  if (titleLower.includes('goal') || titleLower.includes('milestone')) {
    return { Icon: FiTarget, color: '#F3C969', bg: 'rgba(243, 201, 105, 0.08)' };
  }
  if (titleLower.includes('login') || titleLower.includes('device') || titleLower.includes('security') || titleLower.includes('sign-in')) {
    return { Icon: FiShield, color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' };
  }
  if (titleLower.includes('report') || titleLower.includes('weekly')) {
    return { Icon: FiBarChart2, color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' };
  }
  if (titleLower.includes('subscription') || titleLower.includes('renew') || titleLower.includes('reminder')) {
    return { Icon: FiBell, color: '#FF8A33', bg: 'rgba(255, 138, 51, 0.08)' };
  }

  // Default fallbacks based on type
  switch (item.type) {
    case 'transaction':
      return { Icon: FiDollarSign, color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' };
    case 'budget':
      return { Icon: FiAlertTriangle, color: '#FF8A33', bg: 'rgba(255, 138, 51, 0.08)' };
    case 'system':
      return { Icon: FiShield, color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' };
    default:
      return { Icon: FiBell, color: '#A433FF', bg: 'rgba(164, 51, 255, 0.08)' };
  }
};

const formatTimeAgo = (dateString) => {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch (e) {
    return '';
  }
};

// Group notifications by date sections
const getSectionData = (notifs) => {
  const today = [];
  const yesterday = [];
  const earlierThisWeek = [];
  const older = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 7);

  notifs.forEach(n => {
    const date = new Date(n.created_at);
    if (date >= startOfToday) {
      today.push(n);
    } else if (date >= startOfYesterday) {
      yesterday.push(n);
    } else if (date >= startOfWeek) {
      earlierThisWeek.push(n);
    } else {
      older.push(n);
    }
  });

  return [
    { title: 'TODAY', data: today },
    { title: 'YESTERDAY', data: yesterday },
    { title: 'EARLIER THIS WEEK', data: earlierThisWeek },
    { title: 'OLDER', data: older }
  ].filter(section => section.data.length > 0);
};

const FILTER_TYPES = ['All', 'Transactions', 'Budgets', 'Goals'];

const NotificationsPage = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getNotifications();
      if (res.success && res.data) {
        setNotifications(res.data);
      }
    } catch (err) {
      console.log('[Notification Fetch Error]:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id) => {
    try {
      setNotifications(prev =>
        prev.map(n => n.id === id ? { ...n, is_read: true } : n)
      );
      await markAsRead(id);
    } catch (err) {
      console.log('[Mark Read Error]:', err.message);
      fetchNotifications();
    }
  };

  const handleMarkAllAsRead = async () => {
    const unreadItems = notifications.filter(n => !n.is_read);
    if (unreadItems.length === 0) return;

    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));

    try {
      await Promise.all(unreadItems.map(item => markAsRead(item.id)));
      toast.success('All notifications marked as read');
    } catch (err) {
      console.log('[Mark All Read Error]:', err.message);
      fetchNotifications();
    }
  };

  const handleDelete = async (id) => {
    try {
      setNotifications(prev => prev.filter(n => n.id !== id));
      await deleteNotification(id);
    } catch (err) {
      console.log('[Delete Notification Error]:', err.message);
      fetchNotifications();
    }
  };

  const handleActionPress = (id, path) => {
    handleMarkAsRead(id);
    if (path) navigate(path);
  };

  const renderCardButtons = (item) => {
    const titleLower = item.title?.toLowerCase() || '';

    if (titleLower.includes('budget') || titleLower.includes('limit')) {
      return (
        <div className="notif-action-buttons">
          <button className="notif-btn-primary" onClick={() => handleActionPress(item.id, '/budget')}>
            Adjust Budget
          </button>
          <button className="notif-btn-secondary" onClick={() => handleMarkAsRead(item.id)}>
            Dismiss
          </button>
        </div>
      );
    }
    if (titleLower.includes('insight') || titleLower.includes('ai')) {
      return (
        <div className="notif-action-buttons">
          <button className="notif-btn-primary" onClick={() => handleActionPress(item.id, '/insights')}>
            View Insight
          </button>
        </div>
      );
    }
    if (titleLower.includes('goal') || titleLower.includes('milestone')) {
      return (
        <div className="notif-action-buttons">
          <button className="notif-btn-primary" onClick={() => handleActionPress(item.id, '/stats')}>
            View Goal
          </button>
        </div>
      );
    }
    if (titleLower.includes('login') || titleLower.includes('device') || titleLower.includes('security') || titleLower.includes('sign-in')) {
      return (
        <div className="notif-action-buttons">
          <button className="notif-btn-primary" onClick={() => { toast.success('Sign-in approved.'); handleMarkAsRead(item.id); }}>
            Yes, it's me
          </button>
          <button className="notif-btn-secondary" onClick={() => { toast.error('Access rejected. Admin notified.'); handleMarkAsRead(item.id); }}>
            Reject
          </button>
        </div>
      );
    }
    return null;
  };

  // Highlight currencies and percentages in body text
  const renderBody = (bodyText) => {
    if (!bodyText) return null;
    const regex = /([+-]?[₹$]\d+(?:,\d{3})*(?:\.\d{2})?|\d+%)/g;
    const parts = bodyText.split(regex);

    return (
      <p className="notif-body">
        {parts.map((part, idx) => {
          if (regex.test(part)) {
            const isPositive = part.includes('+');
            return (
              <span key={idx} className={isPositive ? 'highlight-positive' : 'highlight-warning'}>
                {part}
              </span>
            );
          }
          return <span key={idx}>{part}</span>;
        })}
      </p>
    );
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  // Filter logic
  const filteredNotifications = notifications.filter(n => {
    if (selectedFilter === 'All') return true;
    if (selectedFilter === 'Transactions') return n.type === 'transaction';
    if (selectedFilter === 'Budgets') return n.type === 'budget';
    if (selectedFilter === 'Goals') {
      const titleLower = n.title?.toLowerCase() || '';
      const bodyLower = n.body?.toLowerCase() || '';
      return n.type === 'goal' || titleLower.includes('goal') || bodyLower.includes('goal') || titleLower.includes('milestone');
    }
    return true;
  });

  const sections = getSectionData(filteredNotifications);

  return (
    <div className="notifications-page">
      {/* Header */}
      <div className="notif-page-header">
        <div className="notif-header-left">
          <FiBell className="notif-header-icon" />
          <div>
            <h1>Notifications</h1>
            <p className="notif-header-subtitle">
              {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}` : 'All caught up!'}
            </p>
          </div>
        </div>
        <button
          className={`notif-mark-all-btn ${unreadCount === 0 ? 'disabled' : ''}`}
          onClick={handleMarkAllAsRead}
          disabled={unreadCount === 0}
        >
          <FiCheckCircle />
          <span>Mark all read</span>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="notif-filters">
        {FILTER_TYPES.map(filter => (
          <button
            key={filter}
            className={`notif-pill ${selectedFilter === filter ? 'active' : ''}`}
            onClick={() => setSelectedFilter(filter)}
          >
            {selectedFilter === filter && <span className="pill-dot" />}
            {filter}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="notif-loading">
          <div className="notif-spinner" />
          <p>Loading notifications...</p>
        </div>
      ) : sections.length === 0 ? (
        <div className="notif-empty-container">
          <div className="notif-empty-card">
            <div className="notif-empty-icon-wrapper">
              <div className="notif-empty-ring-outer">
                <div className="notif-empty-ring-inner">
                  <FiBell size={32} />
                </div>
              </div>
            </div>
            <div className="notif-empty-badge">Inbox Clear</div>
            <h3>All Caught Up!</h3>
            <p>Your inbox is clean. We'll notify you here when transactions, budget updates, or alerts require your attention.</p>
          </div>
        </div>
      ) : (
        <div className="notif-sections">
          {/* Swipe tip */}
          <div className="notif-tip">
            <FiInfo size={14} />
            <span>Hover over any notification to reveal actions</span>
          </div>

          {sections.map(section => (
            <div key={section.title} className="notif-section">
              <div className="notif-section-header">{section.title}</div>
              <div className="notif-section-list">
                {section.data.map(item => {
                  const meta = getNotificationMeta(item);
                  const MetaIcon = meta.Icon;
                  return (
                    <div
                      key={item.id}
                      className={`notif-card ${!item.is_read ? 'unread' : ''}`}
                      onClick={() => { if (!item.is_read) handleMarkAsRead(item.id); }}
                    >
                      <div className="notif-card-icon" style={{ backgroundColor: meta.bg }}>
                        <MetaIcon size={20} color={meta.color} />
                      </div>

                      <div className="notif-card-content">
                        <div className="notif-card-header">
                          <span className={`notif-title ${!item.is_read ? 'unread-title' : ''}`}>
                            {item.title}
                          </span>
                          {!item.is_read && <span className="notif-unread-dot" style={{ backgroundColor: meta.color }} />}
                        </div>
                        {renderBody(item.body)}
                        {renderCardButtons(item)}
                        <span className="notif-time">{formatTimeAgo(item.created_at)}</span>
                      </div>

                      <div className="notif-card-actions">
                        {!item.is_read && (
                          <button
                            className="notif-action-icon"
                            title="Mark as read"
                            onClick={(e) => { e.stopPropagation(); handleMarkAsRead(item.id); }}
                          >
                            <FiCheckCircle size={16} />
                          </button>
                        )}
                        <button
                          className="notif-action-icon delete"
                          title="Delete"
                          onClick={(e) => { e.stopPropagation(); handleDelete(item.id); }}
                        >
                          <FiTrash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
