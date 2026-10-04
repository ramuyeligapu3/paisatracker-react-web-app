// src/pages/auth/AuthPage.jsx
import React, { useState } from 'react';
import AuthForm from './AuthForm';
import { MdTrendingUp, MdShield, MdPsychology, MdTrackChanges, MdAccountBalanceWallet, MdFormatQuote } from 'react-icons/md';
import './AuthPage.css';

const AuthPage = () => {
  const [view, setView] = useState('login');

  return (
    <div className="auth-page">
      {/* Left Hero Brand Panel (Desktop & Tablet) */}
      <div className="auth-hero-panel">
        <div className="hero-grid-pattern"></div>
        <div className="hero-glow-orb orb-1"></div>
        <div className="hero-glow-orb orb-2"></div>

        {/* Floating Glassmorphism Metric Widget 1 (Top Right) */}
        <div className="floating-widget widget-savings fade-in-down">
          <div className="widget-header">
            <span className="widget-value">₹1,24,500</span>
            <span className="widget-badge positive"><MdTrendingUp size={14} /> +18.4%</span>
          </div>
          <span className="widget-label">Monthly Savings</span>
        </div>

        {/* Floating Glassmorphism Metric Widget 2 (Middle Right) */}
        <div className="floating-widget widget-budget fade-in-up">
          <div className="widget-status-indicator">
            <span className="status-dot green"></span>
            <span className="status-text">Budget Status</span>
          </div>
          <div className="widget-title">On Track</div>
          <span className="widget-sub">All 6 budgets healthy</span>
        </div>

        <div className="hero-content">
          {/* Brand Logo Header */}
          <div className="hero-brand">
            <div className="brand-icon-box">
              <span className="brand-currency-symbol">₹</span>
            </div>
            <span className="brand-name">Paisaa<span className="brand-accent">Tracker</span></span>
          </div>

          {/* Pill Badge */}
          <div className="hero-pill">
            <span className="pill-icon">⚡</span>
            <span>NEXT-GEN FINANCE TRACKER</span>
          </div>

          {/* Main Hero Headline */}
          <h1 className="hero-title">
            Take Full Control <br />
            of Your <span className="gradient-highlight">Financial Future</span>
          </h1>

          <p className="hero-subtitle">
            Track expenses, plan budgets, set goals, and get AI-powered insights — all in one beautifully simple app designed for modern India.
          </p>

          {/* Key Metrics Stats Counters */}
          <div className="hero-stats-grid">
            <div className="stat-box">
              <span className="stat-num">20+</span>
              <span className="stat-lbl">Active Users</span>
            </div>
            <div className="stat-box">
              <span className="stat-num">500+</span>
              <span className="stat-lbl">Transactions Tracked</span>
            </div>
            <div className="stat-box">
              <span className="stat-num">4.9★</span>
              <span className="stat-lbl">App Rating</span>
            </div>
          </div>

          {/* Feature Badges */}
          <div className="hero-feature-tags">
            <span className="feature-tag"><MdPsychology size={16} /> AI Insights</span>
            <span className="feature-tag"><MdShield size={16} /> Bank-Level Security</span>
            <span className="feature-tag"><MdTrackChanges size={16} /> Smart Goals</span>
            <span className="feature-tag"><MdTrendingUp size={16} /> Live Analytics</span>
            <span className="feature-tag"><MdAccountBalanceWallet size={16} /> Multi-Wallet</span>
          </div>

          {/* Testimonial Quote Card */}
          <div className="hero-testimonial-card">
            <MdFormatQuote className="quote-icon" size={32} />
            <p className="testimonial-text">
              "Paisaatracker completely transformed how I manage money. The AI suggestions helped me save ₹18,000 extra last year!"
            </p>
            <div className="testimonial-user">
              <div className="user-avatar">PS</div>
              <div className="user-info">
                <span className="user-name">Priya Sharma</span>
                <span className="user-role">Financial Analyst, Mumbai</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="auth-form-panel">
        <AuthForm view={view} onSwitchView={setView} />
      </div>
    </div>
  );
};

export default AuthPage;
