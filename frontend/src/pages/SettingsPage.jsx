// frontend/src/pages/SettingsPage.jsx
import React, { useState, useEffect } from "react";
import {
  MdPerson,
  MdLock,
  MdTune,
  MdLogout,
  MdSettings,
  MdEmail,
  MdChevronRight,
  MdAdminPanelSettings,
} from "react-icons/md";
import Toast from "../components/Toast";
import { getProfile, updateProfile, changePassword } from "../apis/profileApi";
import api from "../apis/api";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import "./SettingsPage.css";

const CURRENCIES = [
  { code: "INR", symbol: "₹", label: "Indian Rupee (₹)" },
  { code: "USD", symbol: "$", label: "US Dollar ($)" },
  { code: "EUR", symbol: "€", label: "Euro (€)" },
];

const TABS = [
  { id: "profile", label: "Profile", icon: MdPerson },
  { id: "password", label: "Change Password", icon: MdLock },
  { id: "preferences", label: "Preferences", icon: MdTune },
  { id: "plans", label: "Membership Plans", icon: MdAdminPanelSettings },
  { id: "logout", label: "Logout", icon: MdLogout, danger: true },
];

const SettingsPage = () => {
  const { role, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("profile");
  const [profile, setProfile] = useState({ email: "", display_name: "", currency: "INR", email_digest: true });
  const [displayName, setDisplayName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [emailDigest, setEmailDigest] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ show: false, message: "", type: "success" });

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  const showToast = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: "", type }), 3000);
  };

  useEffect(() => {
    const fetchHistory = async () => {
      setHistoryLoading(true);
      try {
        const res = await api.get("/api/payments/history", { skipGlobalLoader: true });
        if (res.data.success && Array.isArray(res.data.data)) {
          setHistory(res.data.data);
        }
      } catch (e) {
        console.error("Failed to fetch payment history:", e);
      } finally {
        setHistoryLoading(false);
      }
    };
    if (activeTab === "plans") {
      fetchHistory();
    }
  }, [activeTab]);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await getProfile();
        if (res.success && res.data) {
          setProfile(res.data);
          setDisplayName(res.data.display_name || "");
          setCurrency(res.data.currency || "INR");
          setEmailDigest(res.data.email_digest !== false);
        }
      } catch (err) {
        console.error(err);
        showToast("Failed to load profile", "error");
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateProfile({ display_name: displayName, currency, email_digest: emailDigest });
      showToast("Profile updated successfully ✓");
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to update profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) { showToast("Password must be at least 6 characters", "error"); return; }
    if (newPassword !== confirmPassword) { showToast("Passwords do not match", "error"); return; }
    try {
      setChangingPassword(true);
      await changePassword(currentPassword, newPassword);
      showToast("Password updated successfully ✓");
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to update password", "error");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Get initials for avatar
  const initials = (profile.display_name || profile.email || "U")
    .split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="sp-page">
      {/* Page header */}
      <header className="sp-header">
        <h2><MdSettings size={28} style={{ verticalAlign: "middle", marginRight: 8 }} />Settings</h2>
        <p className="sp-header-sub">Manage your account and preferences</p>
      </header>

      <div className="sp-layout">
        {/* ── Left Sidebar ─────────────────────────────── */}
        <aside className="sp-sidebar">
          {/* Mini profile card */}
          <div className="sp-sidebar-profile">
            <div className="sp-avatar">{initials}</div>
            <div className="sp-sidebar-profile-info">
              <div className="sp-sidebar-name">{profile.display_name || "User"}</div>
              <div className="sp-sidebar-email" title={profile.email}>{profile.email}</div>
            </div>
          </div>

          {/* Tabs */}
          <nav className="sp-tabs">
            {role === 'super_admin' && (
              <button
                className="sp-tab"
                style={{ background: 'rgba(42, 187, 140, 0.1)', color: 'var(--primary-color)', fontWeight: 700 }}
                onClick={() => navigate('/admin')}
              >
                <MdAdminPanelSettings size={20} />
                <span>Super Admin Console</span>
                <MdChevronRight size={18} className="sp-tab-arrow" />
              </button>
            )}
            {TABS.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  className={`sp-tab${isActive ? " sp-tab--active" : ""}${tab.danger ? " sp-tab--danger" : ""}`}
                  onClick={() => {
                    if (tab.id === "logout") { setLogoutConfirm(true); return; }
                    setActiveTab(tab.id);
                    setLogoutConfirm(false);
                  }}
                >
                  <Icon size={20} />
                  <span>{tab.label}</span>
                  {!tab.danger && <MdChevronRight size={18} className="sp-tab-arrow" />}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* ── Right Content Panel ───────────────────────── */}
        <main className="sp-content">

          {/* ── PROFILE TAB ──────────────────────────────── */}
          {activeTab === "profile" && !logoutConfirm && (
            <div className="sp-panel sp-anim">
              <div className="sp-panel-head">
                <MdPerson size={24} />
                <h3>Profile Information</h3>
              </div>

              {loading ? (
                <div className="sp-skeleton-wrap">
                  {[1, 2, 3].map(i => <div key={i} className="sp-skeleton" />)}
                </div>
              ) : (
                <>
                  <div className="sp-field">
                    <label><MdEmail size={16} style={{ verticalAlign: "middle", marginRight: 4 }} />Email address</label>
                    <input type="text" value={profile.email || ""} readOnly disabled />
                    <span className="sp-field-hint">Email cannot be changed</span>
                  </div>
                  <div className="sp-field">
                    <label>Display name</label>
                    <input
                      type="text"
                      placeholder="Your name"
                      value={displayName}
                      onChange={e => setDisplayName(e.target.value)}
                    />
                  </div>
                  <div className="sp-field">
                    <label>Currency</label>
                    <select value={currency} onChange={e => setCurrency(e.target.value)}>
                      {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
                    </select>
                  </div>
                  <button className="sp-save-btn" onClick={handleSave} disabled={saving}>
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* ── PASSWORD TAB ─────────────────────────────── */}
          {activeTab === "password" && !logoutConfirm && (
            <div className="sp-panel sp-anim">
              <div className="sp-panel-head">
                <MdLock size={24} />
                <h3>Change Password</h3>
              </div>
              <form onSubmit={handleChangePassword}>
                <div className="sp-field">
                  <label>Current password</label>
                  <input type="password" placeholder="Enter current password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required />
                </div>
                <div className="sp-field">
                  <label>New password</label>
                  <input type="password" placeholder="At least 6 characters" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={6} />
                </div>
                <div className="sp-field">
                  <label>Confirm new password</label>
                  <input type="password" placeholder="Re-enter new password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={6} />
                </div>
                <button type="submit" className="sp-save-btn" disabled={changingPassword || !currentPassword || !newPassword || !confirmPassword}>
                  {changingPassword ? "Updating…" : "Update password"}
                </button>
              </form>
            </div>
          )}

          {/* ── PREFERENCES TAB ──────────────────────────── */}
          {activeTab === "preferences" && !logoutConfirm && (
            <div className="sp-panel sp-anim">
              <div className="sp-panel-head">
                <MdTune size={24} />
                <h3>Preferences</h3>
              </div>
              <div className="sp-toggle-row">
                <div>
                  <div className="sp-toggle-label">Monthly email summary</div>
                  <div className="sp-toggle-desc">Receive a monthly spending digest by email</div>
                </div>
                <button
                  type="button"
                  className={`sp-toggle ${emailDigest ? "on" : ""}`}
                  onClick={() => setEmailDigest(v => !v)}
                  role="switch"
                  aria-checked={emailDigest}
                >
                  <span className="sp-toggle-knob" />
                </button>
              </div>
              <button className="sp-save-btn" onClick={handleSave} disabled={saving} style={{ marginTop: "1.5rem" }}>
                {saving ? "Saving…" : "Save preferences"}
              </button>
            </div>
          )}

          {/* ── MEMBERSHIP PLANS TAB ───────────────────── */}
          {activeTab === "plans" && !logoutConfirm && (
            <div className="sp-panel sp-anim">
              <div className="sp-panel-head">
                <MdAdminPanelSettings size={24} />
                <h3>Membership Plans & Subscriptions</h3>
              </div>
              <p style={{ color: "var(--text-muted)", margin: "0.5rem 0 1.25rem 0" }}>
                Upgrade your tier to unlock advanced AI financial advice, automatic report generators, and custom alerts.
              </p>
              <button className="sp-save-btn" onClick={() => navigate("/plans")} style={{ marginBottom: "2rem" }}>
                View All Plans & Upgrade →
              </button>

              <div style={{ paddingTop: "1.5rem", borderTop: "1px solid rgba(255, 255, 255, 0.08)" }}>
                <h4 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "1rem", color: "var(--text-main)" }}>
                  My Purchase & Billing History
                </h4>

                {historyLoading ? (
                  <div style={{ color: "var(--text-muted)", padding: "1rem 0" }}>Loading purchase history...</div>
                ) : history.length === 0 ? (
                  <div style={{
                    background: "rgba(255, 255, 255, 0.02)",
                    border: "1px solid rgba(255, 255, 255, 0.06)",
                    borderRadius: "12px",
                    padding: "1.25rem",
                    color: "var(--text-muted)",
                    fontSize: "0.875rem"
                  }}>
                    No transaction records found yet.
                  </div>
                ) : (
                  <div className="admin-table-container">
                    <table className="admin-custom-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Ref ID</th>
                          <th>Amount</th>
                          <th>Method</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map((tx) => (
                          <tr key={tx.payment_id}>
                            <td style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>
                              {new Date(tx.created_at).toLocaleString()}
                            </td>
                            <td style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--primary-color)", fontSize: "0.8rem" }}>
                              {tx.payment_id}
                            </td>
                            <td style={{ fontWeight: 800, fontSize: "0.85rem" }}>
                              ₹{tx.amount?.toLocaleString()} {tx.currency?.toUpperCase()}
                            </td>
                            <td style={{ textTransform: "uppercase", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                              {tx.gateway} ({tx.payment_method})
                            </td>
                            <td>
                              {(() => {
                                const s = (tx.status || "").toLowerCase();
                                const isGreen = s === "success";
                                const isRed = s === "failed" || s === "cancelled" || s === "refunded" || s === "refund_pending";
                                return (
                                  <span style={{
                                    padding: "3px 10px",
                                    borderRadius: "20px",
                                    fontSize: "0.7rem",
                                    fontWeight: 800,
                                    textTransform: "uppercase",
                                    background: isGreen ? "rgba(16, 185, 129, 0.15)" : isRed ? "rgba(239, 68, 68, 0.15)" : "rgba(234, 179, 8, 0.15)",
                                    color: isGreen ? "#10b981" : isRed ? "#ef4444" : "#eab308",
                                    border: `1px solid ${isGreen ? "#10b981" : isRed ? "#ef4444" : "#eab308"}`
                                  }}>
                                    {tx.status}
                                  </span>
                                );
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── LOGOUT CONFIRM PANEL ─────────────────────── */}
          {logoutConfirm && (
            <div className="sp-panel sp-anim sp-panel--danger">
              <div className="sp-logout-icon-wrap">
                <MdLogout size={40} />
              </div>
              <h3 className="sp-logout-title">Sign out of PaisaTracker?</h3>
              <p className="sp-logout-desc">
                You'll need to sign back in to access your account. All your data is safely saved.
              </p>
              <div className="sp-logout-actions">
                <button className="sp-cancel-btn" onClick={() => { setLogoutConfirm(false); setActiveTab("profile"); }}>
                  Cancel
                </button>
                <button className="sp-danger-btn" onClick={handleLogout}>
                  <MdLogout size={18} /> Yes, Sign out
                </button>
              </div>
            </div>
          )}

        </main>
      </div>

      <Toast show={toast.show} message={toast.message} type={toast.type} />
    </div>
  );
};

export default SettingsPage;
