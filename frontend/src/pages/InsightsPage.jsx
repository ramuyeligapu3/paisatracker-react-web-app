import React, { useState, useEffect, useCallback } from 'react';
import { MdArrowBack, MdAutoAwesome } from 'react-icons/md';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAiInsights } from '../apis/transactionApi';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import './InsightsPage.css';

const InsightsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const fetchInsights = useCallback(async () => {
    if (!user) return;
    try {
      const res = await getAiInsights(user);
      if (res.success) {
        setData(res.data);
      }
    } catch (err) {
      console.error('[API Error]:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  if (loading) {
    return (
      <div className="insights-loader-container">
        <div className="insights-loader"></div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="insights-page-wrapper">
        <div className="insights-header">
          <div className="insights-back-btn" onClick={() => navigate(-1)}>
            <MdArrowBack size={24} color="#1E293B" />
          </div>
          <h1 className="insights-title">AI Insights</h1>
          <div className="insights-back-btn" style={{ visibility: 'hidden' }}>
            <MdAutoAwesome size={24} />
          </div>
        </div>
        
        <div style={{ marginTop: '5vh', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '0 20px', paddingBottom: '120px' }}>
          <div style={{ background: '#FFF7ED', padding: '24px', borderRadius: '50%', marginBottom: '24px' }}>
            <MdAutoAwesome size={48} color="#F97316" />
          </div>
          <h2 style={{ fontSize: '24px', fontWeight: '800', color: '#1E293B', marginBottom: '12px' }}>Not Enough Data Yet</h2>
          <p style={{ color: '#64748B', maxWidth: '300px', lineHeight: '1.6', fontSize: '15px' }}>
            Add more transactions and let our AI analyze your spending patterns to generate personalized financial insights.
          </p>
          <button 
            onClick={() => navigate('/')}
            style={{ 
              marginTop: '32px', 
              width: '100%', 
              maxWidth: '200px', 
              padding: '14px', 
              background: '#10B981', 
              color: 'white', 
              border: 'none', 
              borderRadius: '16px', 
              fontWeight: '700', 
              fontSize: '16px',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
            }}
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const { health, smartRecommendations, upcomingCashflow, spendingBreakdown, deeperInsights, actionPlan } = data;

  // Pie chart data formatting
  let pieData = spendingBreakdown.map((item) => ({
    name: item.category,
    value: item.percent,
    color: item.color,
  }));

  if (pieData.length === 0) {
    pieData = [{ name: 'Empty', value: 100, color: '#E2E8F0' }];
  }

  // Health score pie formatting
  const healthScore = health.score;
  const healthData = [
    { name: 'Score', value: healthScore, color: '#FFFFFF' },
    { name: 'Remaining', value: 100 - healthScore, color: 'rgba(255,255,255,0.25)' },
  ];

  return (
    <div className="insights-page-wrapper">
      {/* Header */}
      <div className="insights-header">
        <div className="insights-back-btn" onClick={() => navigate(-1)}>
          <MdArrowBack size={24} color="#1E293B" />
        </div>
        <h1 className="insights-title">AI Insights</h1>
        <div className="insights-back-btn" style={{ visibility: 'hidden' }}>
          <MdAutoAwesome size={24} />
        </div>
      </div>

      <div className="insights-content">
        {/* 1. HERO SCORE CARD */}
        <div className="insights-hero-card">
          <h2 className="insights-hero-title">Financial Health Score</h2>
          
          <div className="insights-gauge-container">
            <ResponsiveContainer width={180} height={180}>
              <PieChart>
                <Pie
                  data={healthData}
                  cx="50%"
                  cy="50%"
                  startAngle={90}
                  endAngle={-270}
                  innerRadius={70}
                  outerRadius={90}
                  stroke="none"
                  dataKey="value"
                >
                  {healthData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="insights-gauge-inner">
              <div className="insights-gauge-score">{health.score}</div>
              <div className="insights-gauge-status">{health.status}</div>
            </div>
          </div>

          <p className="insights-insight-text">
            {health.messagePrefix}
            <span style={{ color: '#A7F3D0', fontWeight: '800' }}>{health.highlight}</span>
            {health.messageSuffix}
          </p>

          <div className="insights-pill-row">
            <div className="insights-pill" style={{ backgroundColor: '#EFF6FF', borderColor: '#DBEAFE', color: '#64748B' }}>
              {health.runway}
            </div>
            <div className="insights-pill" style={{ backgroundColor: '#ECFDF5', borderColor: '#D1FAE5', color: '#10B981' }}>
              Debt-to-income: {health.debtToIncome}
            </div>
          </div>
        </div>

        {/* BENTO GRID: 2 COLUMNS ON DESKTOP */}
        <div className="insights-card bento-card">
          <div className="insights-section-header">
            <h3 className="insights-section-title">Smart Recommendations</h3>
            <span className="insights-powered-by">Powered by AI</span>
          </div>

          {smartRecommendations.map((rec, index) => {
            let iconBg = '#FEF3C7', iconColor = '#F59E0B';
            if (rec.type === 'success') { iconBg = '#ECFDF5'; iconColor = '#10B981'; }
            if (rec.type === 'danger') { iconBg = '#FEE2E2'; iconColor = '#EF4444'; }

            return (
              <div key={index} className="insights-rec-header" style={{flexDirection: 'column', gap: '16px', marginBottom: '32px'}}>
                <div style={{display: 'flex', alignItems: 'flex-start', width: '100%'}}>
                  <div className="insights-rec-icon" style={{ backgroundColor: iconBg, color: iconColor }}>
                    <MdAutoAwesome size={24} />
                  </div>
                  <div className="insights-rec-title-box">
                    <h4 className="insights-rec-title">{rec.title}</h4>
                    <p className="insights-rec-desc">{rec.description}</p>
                  </div>
                </div>

                <div style={{width: '100%'}}>
                  {rec.buttonType === 'solid' && (
                    <button className="insights-btn-solid">{rec.buttonText}</button>
                  )}
                  {rec.buttonType === 'outline' && (
                    <button className="insights-btn-outline">{rec.buttonText}</button>
                  )}
                  {rec.buttonType === 'solid_dual' && (
                    <div className="insights-dual-btn-row">
                      <button className="insights-btn-solid" style={{ flex: 1, marginRight: '8px' }}>{rec.buttonText}</button>
                      <button className="insights-btn-outline" style={{ flex: 1, marginLeft: '8px' }}>{rec.secondButtonText}</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 3. UPCOMING CASHFLOW */}
        <div className="insights-card bento-card">
          <div className="insights-section-header">
            <h3 className="insights-section-title">Upcoming Cashflow</h3>
          </div>
          <div className="insights-chart-container">
            <ResponsiveContainer width="100%" height={120}>
              <BarChart data={upcomingCashflow.chart} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                <Tooltip
                  cursor={{ fill: 'transparent' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="insights-tooltip">
                          <div>{payload[0].payload.tooltip}</div>
                          <div className="insights-tooltip-triangle" />
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="value" radius={[4, 4, 4, 4]}>
                  {upcomingCashflow.chart.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.isToday ? '#3B82F6' : (index === 3 ? '#FEC0CA' : '#DBEAFE')} />
                  ))}
                </Bar>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} dy={10} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="insights-cf-numbers">
            <span className="insights-cf-text">Predicted inflow: <span style={{ color: '#10B981', fontWeight: '700' }}>{upcomingCashflow.predictedInflow}</span></span>
            <span className="insights-cf-text">Predicted outflow: <span style={{ color: '#EF4444', fontWeight: '700' }}>{upcomingCashflow.predictedOutflow}</span></span>
          </div>
          <div className="insights-alert-box">
            <MdAutoAwesome className="insights-alert-icon" />
            <span className="insights-alert-text">{upcomingCashflow.warningMessage}</span>
          </div>
        </div>

        {/* 4. SPENDING BREAKDOWN */}
        <div className="insights-card bento-card">
          <div className="insights-section-header">
            <h3 className="insights-section-title">Spending Breakdown</h3>
            <span className="insights-powered-by">Last 30 Days</span>
          </div>
          <div className="insights-row-card" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '24px' }}>
            <div className="insights-pie-wrapper" style={{ width: '180px', height: '180px' }}>
               <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={pieData.length > 1 ? 5 : 0}
                    dataKey="value"
                    stroke="none"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="insights-breakdown-list" style={{ width: '100%', margin: 0 }}>
              {spendingBreakdown.map((item, idx) => {
                if (item.percent <= 0) return null;
                return (
                  <div key={idx} className="insights-breakdown-row">
                    <div className="insights-breakdown-header">
                      <span className="insights-cat-name">{item.category}</span>
                      <span className="insights-cat-amt">{item.amount}</span>
                    </div>
                    <div className="insights-progress-bg">
                      <div className="insights-progress-fill" style={{ width: `${item.percent}%`, backgroundColor: item.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 5. DEEPER AI INSIGHTS */}
        <div className="insights-card bento-card">
          <div className="insights-section-header">
            <h3 className="insights-section-title">Deeper AI Insights</h3>
          </div>
          <div style={{flex: 1}}>
            {deeperInsights.map((d, index) => {
              let dotColor = '#3B82F6';
              if (d.type === 'success') dotColor = '#10B981';
              if (d.type === 'warning') dotColor = '#F59E0B';
              if (d.type === 'danger') dotColor = '#EF4444';

              return (
                <div key={index} className="insights-bullet-row">
                  <div className="insights-bullet-dot" style={{ backgroundColor: dotColor, boxShadow: `0 0 10px ${dotColor}` }} />
                  <div className="insights-bullet-content">
                    <div className="insights-bullet-title">{d.title}</div>
                    <div className="insights-bullet-desc">{d.text}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 6. ACTION PLAN */}
        <div className="insights-card bento-card" style={{ gridColumn: '1 / -1' }}>
          <div className="insights-section-header">
            <h3 className="insights-section-title">This Week's Action Plan</h3>
          </div>
          <div className="insights-action-sub">3 high-impact steps suggested by AI</div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            {actionPlan.map((ap, i) => (
              <div key={i} className="insights-bullet-row" style={{ margin: 0, backgroundColor: 'var(--background-color)', border: '1px solid var(--border-color)' }}>
                <div className="insights-bullet-dot" style={{ backgroundColor: ap.dotColor, marginTop: '6px', boxShadow: `0 0 10px ${ap.dotColor}` }} />
                <div className="insights-action-text">{ap.text}</div>
              </div>
            ))}
          </div>

          <div className="insights-action-footer">
             <span className="insights-action-footer-text">You can edit or snooze steps anytime.</span>
             <span className="insights-action-footer-link">View all</span>
          </div>
        </div>

      </div>
    </div>
  );
};

export default InsightsPage;
