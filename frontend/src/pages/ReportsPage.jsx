import React, { useState, useEffect, useCallback } from 'react';
import {
  getTransactions,
  getCategories,
  getAccounts,
  getFullAnalysis,
  exportTransactionsCsv,
  exportTransactionsExcel
} from '../apis/transactionApi';
import {
  FiDownload,
  FiFilter,
  FiSearch,
  FiCalendar,
  FiFileText,
  FiTable,
  FiArrowUp,
  FiArrowDown,
  FiChevronLeft,
  FiChevronRight,
  FiPieChart,
  FiTrendingUp,
  FiTrendingDown,
  FiActivity,
  FiLayout,
  FiClock,
  FiAlertCircle
} from 'react-icons/fi';
import { MdGridOn, MdAnalytics } from 'react-icons/md';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend, PieChart, Pie, Cell } from 'recharts';
import { toast } from 'react-toastify';
import './ReportsPage.css';

const CURRENCY_SYMBOL = "₹";
const CHART_COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#EF4444", "#06B6D4", "#F97316", "#64748B"];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-tooltip glass-card">
        <p className="tooltip-label">{label}</p>
        <div className="tooltip-items">
          {payload.map((entry, index) => (
            <div key={index} className="tooltip-item">
              <span className="dot" style={{ backgroundColor: entry.color }}></span>
              <span className="name">{entry.name}:</span>
              <span className="value">₹{entry.value.toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

const ReportsPage = () => {
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [exporting, setExporting] = useState(null);
  const [isAnalystView, setIsAnalystView] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // Core Data States
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);

  // Analytics States
  const [summary, setSummary] = useState({ totalIncome: 0, totalExpenses: 0, netBalance: 0, savingsRate: 0 });
  const [chartData, setChartData] = useState([]);
  const [categoryData, setCategoryData] = useState([]);
  const [behaviorData, setBehaviorData] = useState([]);
  const [performanceData, setPerformanceData] = useState([]);
  const [categoryTrends, setCategoryTrends] = useState(null);
  const [forecastData, setForecastData] = useState([]);
  const [topExpenses, setTopExpenses] = useState([]);
  const [momentumAlerts, setMomentumAlerts] = useState([]);

  const [filters, setFilters] = useState({
    search: '',
    category: '',
    account: '',
    startDate: '',
    endDate: '',
    page: 1,
    limit: 10,
    sortBy: 'date',
    sortOrder: 'desc'
  });

  const userId = localStorage.getItem('userId');

  const fetchTransactions = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await getTransactions({ userId, ...filters });
      setTransactions(res.transactions || []);
      setTotalCount(res.total || 0);
    } catch (error) {
      console.error("Error fetching transactions:", error);
      toast.error("Failed to load reports data");
    } finally {
      setLoading(false);
    }
  }, [userId, filters]);

  const fetchMetadata = useCallback(async () => {
    try {
      const [catsRes, accsRes] = await Promise.all([getCategories(), getAccounts()]);
      setCategories(catsRes.data || []);
      setAccounts(accsRes.data || []);
    } catch (error) {
      console.error("Error fetching metadata:", error);
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const res = await getFullAnalysis();
      console.log("DEBUG: Unified Analytics Response:", res);

      const analysisData = res.data || res;

      if (!analysisData || !analysisData.summary) {
        throw new Error("Invalid analytics data structure");
      }

      const { summary, wealthTrajectory, forecast, topExpenses, momentumAlerts, categoryDistribution, categoryTrends, behavior, monthlyPerformance } = analysisData;

      setSummary(summary);
      setChartData(wealthTrajectory || []);
      setForecastData(forecast || []);
      setTopExpenses(topExpenses || []);
      setMomentumAlerts(momentumAlerts || []);
      setCategoryTrends(categoryTrends);
      setBehaviorData(behavior || []);
      setPerformanceData(monthlyPerformance || []);
      setCategoryData(categoryDistribution || []);
    } catch (error) {
      console.error("Error fetching unified analytics:", error);
      toast.error("Failed to load analytics data");
    } finally {
      setAnalyticsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  useEffect(() => {
    if (!isAnalystView) {
      fetchTransactions();
    } else {
      fetchAnalytics();
    }
  }, [isAnalystView, fetchTransactions, fetchAnalytics]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value, page: 1 }));
  };

  const handlePageChange = (newPage) => {
    setFilters(prev => ({ ...prev, page: newPage }));
  };

  const handleSort = (key) => {
    setFilters(prev => ({
      ...prev,
      sortBy: key,
      sortOrder: prev.sortBy === key && prev.sortOrder === 'desc' ? 'asc' : 'desc'
    }));
  };

  const handleExportCsv = async () => {
    setExporting('csv');
    try {
      const res = await exportTransactionsCsv({ startDate: filters.startDate, endDate: filters.endDate });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Transactions_Report_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      toast.success("CSV Report downloaded successfully");
    } catch (error) {
      toast.error("Failed to export CSV");
    } finally {
      setExporting(null);
    }
  };

  const handleExportExcel = async () => {
    setExporting('excel');
    try {
      const res = await exportTransactionsExcel();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Paisaatracker_Premium_Dashboard_${new Date().toISOString().split('T')[0]}.xlsx`);
      document.body.appendChild(link);
      link.click();
      toast.success("Excel Dashboard downloaded successfully");
    } catch (error) {
      toast.error("Failed to export Excel");
    } finally {
      setExporting(null);
    }
  };

  const renderAnalystDashboard = () => {
    if (analyticsLoading) return <div className="loading-state analyst"><div className="spinner" /><p>Analyzing your financial behavior...</p></div>;

    switch (activeTab) {
      case 'overview':
        return (
          <>
            {momentumAlerts.length > 0 && (
              <div className="momentum-banner glass-card">
                <div className="alert-pulse"><FiAlertCircle /></div>
                <div className="momentum-content">
                  <strong>Spending Momentum Shift:</strong>
                  {momentumAlerts.slice(0, 2).map((a, i) => (
                    <span key={i} className="momentum-tag">
                      {a.category} (+{a.increase}%)
                    </span>
                  ))}
                  {momentumAlerts.length > 2 && <span>& {momentumAlerts.length - 2} more...</span>}
                </div>
              </div>
            )}

            <div className="kpi-grid">
              <div className="kpi-card glass-card">
                <div className="kpi-icon income"><FiArrowUp /></div>
                <div className="kpi-info">
                  <label>Capital Inflow</label>
                  <h3>₹{summary.totalIncome.toLocaleString('en-IN')}</h3>
                </div>
              </div>
              <div className="kpi-card glass-card">
                <div className="kpi-icon expense"><FiArrowDown /></div>
                <div className="kpi-info">
                  <label>Total Outflow</label>
                  <h3>₹{summary.totalExpenses.toLocaleString('en-IN')}</h3>
                </div>
              </div>
              <div className="kpi-card glass-card">
                <div className="kpi-icon savings"><FiActivity /></div>
                <div className="kpi-info">
                  <label>Net Surplus</label>
                  <h3>₹{summary.netBalance.toLocaleString('en-IN')}</h3>
                </div>
              </div>
              <div className="kpi-card glass-card health-kpi">
                <div className="kpi-icon health">
                  <div className="health-ring" style={{ '--score': summary.healthScore }}>
                    <span>{summary.healthScore}</span>
                  </div>
                </div>
                <div className="kpi-info">
                  <label>Vitality Score</label>
                  <h3>{summary.healthScore > 80 ? 'Excellent' : summary.healthScore > 60 ? 'Strong' : 'At Risk'}</h3>
                </div>
              </div>
              <div className="kpi-card glass-card">
                <div className="kpi-icon runway"><FiClock /></div>
                <div className="kpi-info">
                  <label>Emergency Runway</label>
                  <h3>{summary.runway} Months</h3>
                </div>
              </div>
              <div className="kpi-card glass-card">
                <div className="kpi-icon velocity">
                  {summary.savingsVelocity >= 0 ? <FiTrendingUp /> : <FiTrendingDown />}
                </div>
                <div className="kpi-info">
                  <label>Savings Velocity</label>
                  <h3 className={summary.savingsVelocity >= 0 ? 'text-success' : 'text-danger'}>
                    {summary.savingsVelocity > 0 ? '+' : ''}{summary.savingsVelocity}%
                  </h3>
                </div>
              </div>
            </div>

            <div className="charts-main-row">
              <div className="intelligence-grid">
                <div className="chart-container glass-card wealth-module">
                  <div className="chart-header">
                    <div className="title-with-badge">
                      <h3>Wealth Momentum</h3>
                      <span className="badge-ai">Predictive AI</span>
                    </div>
                    <div className="chart-subtitle">Historical growth and 3-month projection</div>
                  </div>
                  <ResponsiveContainer width="100%" height={320}>
                    <AreaChart data={[...chartData, ...forecastData]} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorWealth" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorForecast" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.1} />
                          <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.04)" />
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#3b82f6"
                        strokeWidth={3}
                        fillOpacity={1}
                        fill="url(#colorWealth)"
                        connectNulls
                        dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 6, strokeWidth: 0 }}
                        data={chartData}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#8b5cf6"
                        strokeWidth={3}
                        strokeDasharray="5 5"
                        fillOpacity={1}
                        fill="url(#colorForecast)"
                        data={forecastData}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="chart-card glass-card drivers-module">
                  <div className="chart-header">
                    <h3>Primary Outflow Drivers</h3>
                    <div className="chart-subtitle">High-impact expenditure events (YTD)</div>
                  </div>
                  <div className="drivers-list">
                    {topExpenses.map((exp, idx) => (
                      <div key={idx} className="driver-item">
                        <div className="driver-info">
                          <div className="driver-icon"><FiActivity /></div>
                          <div className="driver-meta">
                            <span className="driver-desc">{exp.description}</span>
                            <span className="driver-date">{exp.date} • {exp.category}</span>
                          </div>
                        </div>
                        <div className="driver-amount">₹{exp.amount.toLocaleString('en-IN')}</div>
                      </div>
                    ))}
                    {topExpenses.length === 0 && <div className="empty-mini">No significant drivers identified</div>}
                  </div>
                </div>
              </div>
            </div>

            <div className="secondary-charts-grid">
              <div className="chart-card glass-card">
                <div className="chart-header">
                  <h3>Expense Allocation</h3>
                  <p>Spending by category</p>
                </div>
                <div className="chart-wrapper">
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie data={categoryData} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="bottom" height={36} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="chart-card glass-card">
                <div className="chart-header">
                  <h3>Monthly Performance</h3>
                  <div className="chart-subtitle">Income vs. Expenses Analysis</div>
                </div>
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={performanceData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }} barGap={8}>
                    <defs>
                      <linearGradient id="incomeGradientPerf" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#059669" stopOpacity={0.7} />
                      </linearGradient>
                      <linearGradient id="expenseGradientPerf" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#e11d48" stopOpacity={0.7} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.04)" />
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748b', fontSize: 12 }}
                    />
                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{ fill: 'rgba(0,0,0,0.02)' }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="circle"
                      wrapperStyle={{ paddingBottom: '20px', fontSize: '12px', fontWeight: 600 }}
                    />
                    <Bar
                      dataKey="income"
                      name="Capital Inflow"
                      fill="url(#incomeGradientPerf)"
                      radius={[6, 6, 0, 0]}
                      barSize={24}
                    />
                    <Bar
                      dataKey="expense"
                      name="Total Outflow"
                      fill="url(#expenseGradientPerf)"
                      radius={[6, 6, 0, 0]}
                      barSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        );
      case 'trends':
        return (
          <div className="trends-tab-container glass-card">
            <div className="chart-header">
              <h3>Category Trend Matrix</h3>
              <div className="chart-subtitle">Month-over-Month Expenditure Intensity</div>
            </div>
            <div className="trends-table-wrapper">
              <table className="trends-grid-table">
                <thead>
                  <tr>
                    <th className="cat-label sticky-col">Category</th>
                    {categoryTrends?.months.map(m => <th key={m}>{m}</th>)}
                    <th className="trend-stat">Avg / Month</th>
                    <th className="trend-stat">Momentum</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryTrends?.categories.map(cat => {
                    const values = categoryTrends.months.map(m => categoryTrends.trends[m]?.[cat] || 0);
                    const validValues = values.filter(v => v > 0);
                    const avg = validValues.length > 0 ? validValues.reduce((a, b) => a + b, 0) / validValues.length : 0;

                    // Trend determination (last vs second last)
                    const lastVal = values[values.length - 1] || 0;
                    const prevVal = values[values.length - 2] || 0;
                    const trend = lastVal > prevVal * 1.1 ? 'rising' : lastVal < prevVal * 0.9 ? 'falling' : 'stable';

                    const maxVal = Math.max(...values, 1);

                    return (
                      <tr key={cat}>
                        <td className="cat-label sticky-col">{cat}</td>
                        {categoryTrends.months.map(m => {
                          const val = categoryTrends.trends[m]?.[cat] || 0;
                          const intensity = val / maxVal;

                          const bgColor = val > 0
                            ? `rgba(225, 29, 72, ${0.1 + intensity * 0.7})`
                            : 'rgba(248, 250, 252, 0.5)';

                          const textColor = val > 0
                            ? (intensity > 0.5 ? '#ffffff' : '#1e293b')
                            : '#94a3b8';

                          return (
                            <td
                              key={m}
                              style={{
                                backgroundColor: bgColor,
                                color: textColor,
                                border: '1px solid rgba(0,0,0,0.05)'
                              }}
                              className={val > 0 ? 'has-value' : 'empty-value'}
                            >
                              {val > 0 ? `₹${Math.round(val).toLocaleString('en-IN')}` : '—'}
                            </td>
                          );
                        })}
                        <td className="trend-stat-val">₹{Math.round(avg).toLocaleString('en-IN')}</td>
                        <td className={`trend-stat-val momentum ${trend}`}>
                          {trend === 'rising' ? <FiTrendingUp /> : trend === 'falling' ? <FiTrendingDown /> : <FiActivity />}
                          <span>{trend}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      case 'behavior':
        return (
          <div className="behavior-tab-container glass-card">
            <div className="chart-header">
              <h3>Weekday Spending Profile</h3>
              <div className="chart-subtitle">Identifying recurring patterns in your daily outflow</div>
            </div>
            <div className="chart-wrapper">
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={behaviorData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="behaviorGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.7} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.04)" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 13, fontWeight: 600 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,0,0,0.02)' }}
                    content={<CustomTooltip />}
                  />
                  <Bar
                    dataKey="amount"
                    fill="url(#behaviorGradient)"
                    radius={[10, 10, 0, 0]}
                    barSize={60}
                    animationDuration={1500}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const totalPages = Math.ceil(totalCount / filters.limit);

  return (
    <div className="reports-page dashboard-view">
      <div className="reports-header">
        <div className="header-titles">
          <h1>{isAnalystView ? "Financial Analyst Suite" : "Financial Reports"}</h1>
          <p>{isAnalystView ? "Multi-dimensional analysis of your financial health." : "Analyze and export your spending data with precision."}</p>
        </div>
        <div className="export-actions">
          <button className={`export-btn analyst ${isAnalystView ? 'active' : ''}`} onClick={() => setIsAnalystView(!isAnalystView)}>
            <MdAnalytics />
            <span>{isAnalystView ? "View Standard Logs" : "Interactive Dashboard"}</span>
          </button>
          <button className="export-btn csv" onClick={handleExportCsv} disabled={exporting === 'csv'}>
            {exporting === 'csv' ? <div className="spinner" /> : <FiFileText />}
            <span>CSV</span>
          </button>
          <button className="export-btn excel" onClick={handleExportExcel} disabled={exporting === 'excel'}>
            {exporting === 'excel' ? <div className="spinner" /> : <MdGridOn />}
            <span>Excel Dashboard</span>
          </button>
        </div>
      </div>

      {isAnalystView ? (
        <>
          <div className="reports-tabs-bar glass-card">
            <button className={`tab-item ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
              <FiLayout /> <span>Overview</span>
            </button>
            <button className={`tab-item ${activeTab === 'trends' ? 'active' : ''}`} onClick={() => setActiveTab('trends')}>
              <FiTrendingUp /> <span>Category Trends</span>
            </button>
            <button className={`tab-item ${activeTab === 'behavior' ? 'active' : ''}`} onClick={() => setActiveTab('behavior')}>
              <FiActivity /> <span>Behavioral Analytics</span>
            </button>
          </div>
          {renderAnalystDashboard()}
        </>
      ) : (
        <>
          <div className="reports-filters-container glass-card">
            <div className="filter-group search">
              <FiSearch className="filter-icon" />
              <input type="text" name="search" placeholder="Search..." value={filters.search} onChange={handleFilterChange} />
            </div>
            <div className="filter-group">
              <select name="category" value={filters.category} onChange={handleFilterChange}>
                <option value="">All Categories</option>
                {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div className="filter-group date">
              <FiCalendar className="filter-icon" />
              <input type="date" name="startDate" value={filters.startDate} onChange={handleFilterChange} />
              <span>to</span>
              <input type="date" name="endDate" value={filters.endDate} onChange={handleFilterChange} />
            </div>
          </div>

          <div className="reports-table-container glass-card">
            <div className="table-scroll">
              <table className="premium-table">
                <thead>
                  <tr>
                    <th onClick={() => handleSort('date')}>Date</th>
                    <th onClick={() => handleSort('description')}>Description</th>
                    <th>Category</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array(5).fill(0).map((_, i) => (
                      <tr key={i} className="skeleton-row"><td colSpan="4"><div className="skeleton-line" /></td></tr>
                    ))
                  ) : transactions.length === 0 ? (
                    <tr><td colSpan="4" className="empty-state">No transactions found.</td></tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td>{new Date(tx.date).toLocaleDateString('en-IN')}</td>
                        <td>{tx.description}</td>
                        <td><span className="badge">{tx.category}</span></td>
                        <td className={`amount-cell text-right ${tx.amount < 0 ? 'expense' : 'income'}`}>
                          {tx.amount < 0 ? '-' : '+'}{CURRENCY_SYMBOL}{Math.abs(tx.amount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ReportsPage;
