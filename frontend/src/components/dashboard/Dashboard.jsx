// frontend/src/components/dashboard/Dashboard.jsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Stats from "./Stats";
import Charts from "./Charts";
import Transactions from "./Transactions";
import Actions from "./Actions";
import ExportModal from "./ExportModal";
import TipsCard from "./TipsCard";
import BudgetsCard from "./BudgetsCard";
import GoalsCard from "./GoalsCard";
import RecurringCard from "./RecurringCard";
import BannerCarousel from "./BannerCarousel";
import Toast from "../../components/Toast";
import { BASE_URL } from "../../apis/api";
import { getMonthlySummary, getCategoryDistribution, getDailySpendingAnalytics } from "../../apis/dashboardApi";
import { getTransactions } from "../../apis/transactionApi";
import { getProfile } from "../../apis/profileApi";
import "./Dashboard.css";

const Dashboard = () => {
  const navigate = useNavigate();



  const [summary, setSummary] = useState(null);
  const [categoryData, setCategoryData] = useState([]);
  const [dailySpending, setDailySpending] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [currency, setCurrency] = useState("INR");

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportStartDate, setExportStartDate] = useState("");
  const [exportEndDate, setExportEndDate] = useState("");

  // ✅ Toast state
  const [toast, setToast] = useState({
    show: false,
    message: "",
    type: "success",
  });

  const showToast = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type });
    }, 3000);
  };

  // Fetch summary & category distribution
  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) return;

    const fetchSummary = async () => {
      try {
        const res = await getMonthlySummary(userId, selectedMonth, selectedYear);
        if (res.success) setSummary(res.data);
      } catch (err) {
        console.error(err);
        showToast("Failed to load summary", "error");
      }
    };

    const fetchCategoryDistribution = async () => {
      try {
        const res = await getCategoryDistribution(userId, selectedMonth, selectedYear);
        if (res.success) setCategoryData(res.data || []);
      } catch (err) {
        console.error(err);
        showToast("Failed to load categories", "error");
      } finally {
        setLoadingCategories(false);
      }
    };

    const fetchDailySpending = async () => {
      try {
        const res = await getDailySpendingAnalytics(userId, selectedMonth, selectedYear);
        if (res.success) setDailySpending(res.data || []);
      } catch (err) {
        console.error(err);
      }
    };

    fetchSummary();
    fetchCategoryDistribution();
    fetchDailySpending();
  }, [selectedMonth, selectedYear]);

  const [userPlanName, setUserPlanName] = useState("Free Plan");

  // Fetch profile for currency & plan
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await getProfile();
        if (res.success && res.data) {
          if (res.data.currency) setCurrency(res.data.currency);
          if (res.data.plan_name) setUserPlanName(res.data.plan_name);
        }
      } catch {
        // keep default INR
      }
    };
    fetchProfile();
  }, []);

  // Fetch recent transactions
  useEffect(() => {
    const fetchRecentTransactions = async () => {
      const userId = localStorage.getItem("userId");
      if (!userId) return;

      try {
        const response = await getTransactions({ userId, page: 1, limit: 3 });
        const data = response.data || response;
        setRecentTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      } catch (err) {
        console.error(err);
        showToast("Failed to load transactions", "error");
      }
    };

    fetchRecentTransactions();
  }, []);

  const handleAddTransaction = () => {
    navigate("/transactions", { state: { openAddModal: true } });
  };

  const handleExport = () => setShowExportModal(true);

  const handleGenerateReport = async () => {
    try {
      const token = localStorage.getItem("accessToken");
      const baseUrl = BASE_URL; // Using centralized production URL

      const response = await fetch(`${baseUrl}/api/export-excel`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Export failed');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Paisaatracker_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      showToast("Excel Dashboard exported successfully ✅", "success");
      setShowExportModal(false);
    } catch (err) {
      console.error(err);
      showToast("Excel export failed. Please try again.", "error");
    }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  };

  return (
    <div className="dashboard-page-wrapper">
      <div className="dashboard-header-premium" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="greeting-section">
          <p className="greeting-text">{getGreeting()},</p>
          <h1 className="user-name-text">Explorer 👋</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div 
            onClick={() => navigate('/plans')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: userPlanName.toLowerCase().includes('free') ? 'rgba(255, 255, 255, 0.05)' : 'rgba(16, 185, 129, 0.12)',
              border: `1px solid ${userPlanName.toLowerCase().includes('free') ? 'rgba(255, 255, 255, 0.15)' : '#10b981'}`,
              color: userPlanName.toLowerCase().includes('free') ? 'var(--text-muted)' : '#10b981',
              padding: '6px 14px',
              borderRadius: '20px',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            <span style={{ fontSize: '1rem' }}>⭐</span>
            <span>{userPlanName}</span>
          </div>

          {userPlanName.toLowerCase().includes('free') && (
            <button
              onClick={() => navigate('/plans')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                color: '#ffffff',
                padding: '6px 16px',
                borderRadius: '20px',
                fontWeight: 800,
                fontSize: '0.85rem',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                transition: 'all 0.2s ease'
              }}
            >
              <span>Upgrade to Pro ✨</span>
            </button>
          )}
        </div>
      </div>

      <div className="dashboard-container">
          <BannerCarousel placement="dashboard" />
          <Stats
            summary={summary}
            currency={currency}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
            selectedYear={selectedYear}
            setSelectedYear={setSelectedYear}
          />
          <Actions />

          <Transactions transactions={recentTransactions} currency={currency} />

          {/* Hidden Extra Desktop Widgets (for backward compatibility) */}
          <div style={{ display: 'none' }}>
            <TipsCard summary={summary} />
            <BudgetsCard selectedMonth={selectedMonth} selectedYear={selectedYear} />
            <GoalsCard currency={currency} />
            <RecurringCard currency={currency} categories={["Bills & Utilities", "Entertainment", "Income", "Shopping", "Other"]} />
            <Charts data={categoryData} dailyData={dailySpending} summary={summary} loading={false} />
          </div>
        </div>

      {/* ✅ Toast */}
      <Toast show={toast.show} message={toast.message} type={toast.type} />
    </div>
  );
};

export default Dashboard;
