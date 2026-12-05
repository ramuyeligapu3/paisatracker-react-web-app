// frontend/src/App.jsx
import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AuthPage from './pages/auth/AuthPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import TransactionPage from './pages/transactions/TransactionPage';
import Layout from './layout/Layout';
import AdminLayout from './layout/AdminLayout';
import DashboardPage from './pages/DashboardPage';
import StatsPage from './pages/StatsPage';
import AdminDashboard from './pages/admin/AdminDashboard';
import SettingsPage from './pages/SettingsPage';
import LogoutPage from './pages/LogoutPage';
import BudgetPage from './pages/BudgetPage';
import InsightsPage from './pages/InsightsPage';
import ReportsPage from './pages/ReportsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import NotificationsPage from './pages/NotificationsPage';
import AiChatPage from './pages/AiChatPage';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import { useAuth } from './context/AuthContext';
import SplashLoader from './components/SplashLoader';

import PricingPlansPage from './pages/PricingPlansPage';
import PaymentCheckoutPage from './pages/PaymentCheckoutPage';

const App = () => {
  const { user } = useAuth();
  const [showSplash, setShowSplash] = useState(true);

  return (
    <>
      {showSplash && <SplashLoader onFinish={() => setShowSplash(false)} />}
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AdminRoute />}>
            <Route element={<AdminLayout />}>
              <Route path="admin" element={<AdminDashboard />} />
              <Route path="admin/users" element={<AdminDashboard />} />
              <Route path="admin/plans" element={<AdminDashboard />} />
              <Route path="admin/banners" element={<AdminDashboard />} />
              <Route path="admin/integrations" element={<AdminDashboard />} />
              <Route path="admin/payments" element={<AdminDashboard />} />
              <Route path="admin/gateway-logs" element={<AdminDashboard />} />
              <Route path="admin/apk" element={<AdminDashboard />} />
              <Route path="admin/broadcast" element={<AdminDashboard />} />
              <Route path="admin/security" element={<AdminDashboard />} />
            </Route>
          </Route>

          <Route path="/" element={<Layout />}>
            <Route index element={<DashboardPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="plans" element={<PricingPlansPage />} />
            <Route path="checkout" element={<PaymentCheckoutPage />} />
            <Route path="transactions" element={<TransactionPage />} />
            <Route path="budget" element={<BudgetPage />} />
            <Route path="insights" element={<InsightsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="ai-chat" element={<AiChatPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="logout" element={<LogoutPage />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
};

export default App;
