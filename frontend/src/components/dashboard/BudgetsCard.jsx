// frontend/src/components/dashboard/BudgetsCard.jsx
import React, { useState, useEffect } from 'react';
import { getBudgets, setBudget, bulkSetBudgets } from '../../apis/budgetApi';
import {
  MdChevronLeft, MdChevronRight, MdAdd, MdCheck, MdCategory
} from 'react-icons/md';
import { FiMoreVertical, FiMinusCircle, FiX } from 'react-icons/fi';
import {
  FaUtensils, FaShoppingCart, FaHome, FaCar, FaGasPump,
  FaMoneyBillWave, FaFilm, FaFileInvoiceDollar, FaShoppingBag,
  FaBriefcaseMedical, FaGraduationCap, FaTags, FaUniversity
} from 'react-icons/fa';
import './BudgetsCard.css';

const ALL_CATEGORIES = [
  { name: "Food & Dining", icon: FaUtensils, color: "#F97316", bg: "#FFF7ED" },
  { name: "Groceries", icon: FaShoppingCart, color: "#F59E0B", bg: "#FFFBEB" },
  { name: "Housing/Rent", icon: FaHome, color: "#4F46E5", bg: "#EEF2FF" },
  { name: "Transportation", icon: FaCar, color: "#EF4444", bg: "#FEF2F2" },
  { name: "Fuel", icon: FaGasPump, color: "#F97316", bg: "#FFF7ED" },
  { name: "Income", icon: FaUniversity, color: "#10B981", bg: "#F0FDF4" },
  { name: "Entertainment", icon: FaFilm, color: "#0D9488", bg: "#F0FDFA" },
  { name: "Bills & Utilities", icon: FaFileInvoiceDollar, color: "#2563EB", bg: "#EFF6FF" },
  { name: "Shopping", icon: FaShoppingBag, color: "#E11D48", bg: "#FFF1F2" },
  { name: "Healthcare", icon: FaBriefcaseMedical, color: "#E11D48", bg: "#FFF1F2" },
  { name: "Education", icon: FaGraduationCap, color: "#7C3AED", bg: "#F5F3FF" },
  { name: "Other", icon: FaTags, color: "#6B7280", bg: "#F3F4F6" }
];

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const getCategoryStyles = (category) => {
  const cat = (category || '').toLowerCase();
  if (cat.includes('income') || cat.includes('salary')) return { icon: FaUniversity, bg: '#F0FDF4', fg: '#10B981' };
  if (cat.includes('food') || cat.includes('din') || cat.includes('eat')) return { icon: FaUtensils, bg: '#FFF7ED', fg: '#F97316' };
  if (cat.includes('grocer')) return { icon: FaShoppingCart, bg: '#FFFBEB', fg: '#F59E0B' };
  if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) return { icon: FaHome, bg: '#EEF2FF', fg: '#4F46E5' };
  if (cat.includes('transport') || cat.includes('car') || cat.includes('taxi')) return { icon: FaCar, bg: '#FEF2F2', fg: '#EF4444' };
  if (cat.includes('fuel') || cat.includes('gas')) return { icon: FaGasPump, bg: '#FFF7ED', fg: '#F97316' };
  if (cat.includes('shop') || cat.includes('cloth')) return { icon: FaShoppingBag, bg: '#FFF1F2', fg: '#E11D48' };
  if (cat.includes('bill') || cat.includes('utilit')) return { icon: FaFileInvoiceDollar, bg: '#EFF6FF', fg: '#2563EB' };
  if (cat.includes('entertain') || cat.includes('mov')) return { icon: FaFilm, bg: '#F0FDFA', fg: '#0D9488' };
  if (cat.includes('health') || cat.includes('med')) return { icon: FaBriefcaseMedical, bg: '#FFF1F2', fg: '#E11D48' };
  if (cat.includes('edu') || cat.includes('school')) return { icon: FaGraduationCap, bg: '#F5F3FF', fg: '#7C3AED' };
  return { icon: FaTags, bg: '#F9FAFB', fg: '#6B7280' };
};

const BudgetsCard = ({ selectedMonth, selectedYear, onRefresh }) => {
  const [budgets, setBudgetsState] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewState, setViewState] = useState('list'); // 'list' | 'add' | 'manage'

  // Add Budget state
  const [newCat, setNewCat] = useState('');
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newAmount, setNewAmount] = useState('');
  const [alertThreshold, setAlertThreshold] = useState(80);
  const [saving, setSaving] = useState(false);

  // Manage Budget state
  const [manageBudgets, setManageBudgets] = useState([]);

  // Internal month/year state for the hero date pill (synced to passed props)
  const [internalDate, setInternalDate] = useState(() => {
    const d = new Date();
    d.setMonth((selectedMonth || d.getMonth() + 1) - 1);
    d.setFullYear(selectedYear || d.getFullYear());
    return d;
  });

  const displayMonth = MONTHS[internalDate.getMonth()];
  const displayYear = internalDate.getFullYear();

  // Keep internalDate in sync when props change (from dashboard)
  useEffect(() => {
    const d = new Date(internalDate);
    d.setMonth(selectedMonth - 1);
    d.setFullYear(selectedYear);
    setInternalDate(d);
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    fetchBudgets();
  }, [internalDate]); // Fetch when the internal date changes

  const fetchBudgets = async () => {
    try {
      setLoading(true);
      const m = internalDate.getMonth() + 1;
      const y = internalDate.getFullYear();
      const res = await getBudgets(m, y);
      if (res.success && res.data) setBudgetsState(res.data);
      else setBudgetsState([]);
    } catch (err) {
      console.error(err);
      setBudgetsState([]);
    } finally {
      setLoading(false);
    }
  };

  const changeMonth = (offset) => {
    const d = new Date(internalDate);
    d.setMonth(d.getMonth() + offset);
    setInternalDate(d);
  };

  const handleCreateBudget = async () => {
    if (!newAmount || parseFloat(newAmount) <= 0 || !newCat) {
      alert("Please enter a valid amount and select a category.");
      return;
    }
    try {
      setSaving(true);
      const m = internalDate.getMonth() + 1;
      const y = internalDate.getFullYear();
      await setBudget(newCat, m, y, parseFloat(newAmount));
      setNewAmount('');
      setNewCat('');
      setViewState('list');
      await fetchBudgets();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert("Failed to create budget limit.");
    } finally {
      setSaving(false);
    }
  };

  const openManageModal = () => {
    // Filter out the internal __TOTAL__ object before setting manage state
    const filteredBudgets = budgets.filter(b => b.category !== '__TOTAL__');
    setManageBudgets(JSON.parse(JSON.stringify(filteredBudgets)));
    setViewState('manage');
  };

  const saveManagedBudgets = async () => {
    try {
      setSaving(true);
      const m = internalDate.getMonth() + 1;
      const y = internalDate.getFullYear();

      const payload = manageBudgets.map(b => ({
        category: b.category,
        amount: parseFloat(b.budget_amount) || 0
      }));

      await bulkSetBudgets(m, y, payload);

      setViewState('list');
      await fetchBudgets();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error("Bulk save error:", err);
      alert("Failed to save budgets");
    } finally {
      setSaving(false);
    }
  };

  if (loading && budgets.length === 0) {
    return (
      <div className="budget-loading">
        <div className="spinner"></div>
      </div>
    );
  }

  // Derived totals
  const totalSpent = budgets.reduce((s, b) => s + (b.spent_amount || 0), 0);
  const totalLimit = budgets.reduce((s, b) => s + (b.budget_amount || 0), 0);
  const leftToSpend = totalLimit - totalSpent;
  const totalPercentage = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
  const isTotalOver = totalPercentage > 100;

  const renderContent = () => {
    // ─── ADD BUDGET VIEW ────────────────────────────────────────────────────────
    if (viewState === 'add') {
      const selectedCat = ALL_CATEGORIES.find(c => c.name === newCat) || ALL_CATEGORIES[ALL_CATEGORIES.length - 1];
      const SelectedIcon = selectedCat.icon;
      return (
        <div className="budget-mobile-view">
          <div className="budget-nav-header">
            <button className="icon-btn" onClick={() => setViewState('list')}>
              <MdChevronLeft size={28} />
            </button>
            <h2>Add Budget</h2>
            <div style={{ width: 38 }}></div>
          </div>

          <div className="add-budget-content">
            <div className="amount-section">
              <span className="section-label">TOTAL AMOUNT</span>
              <div className="amount-input-row">
                <span className="amount-currency">₹</span>
                <input
                  type="number"
                  className="amount-input-hero"
                  placeholder="0.00"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  autoFocus
                />
              </div>
            </div>

            <div className="input-group">
              <span className="section-label">CATEGORY</span>
              <div className="budget-selectable-row cursor-pointer" onClick={() => setShowCategoryModal(true)}>
                <div className="budget-row-icon" style={{ backgroundColor: selectedCat.bg }}>
                  <SelectedIcon size={18} color={selectedCat.color} />
                </div>
                <div className="budget-row-label">Category</div>
                <div className="budget-row-value-group">
                  <span className="budget-row-value">{newCat || 'Select Category'}</span>
                  <MdChevronRight size={18} color="#A0AEC0" />
                </div>
              </div>
            </div>

            <div className="input-group">
              <span className="section-label">BUDGET PERIOD</span>
              <div className="hero-date-pill" style={{ background: '#F1F5F9', color: '#1E293B', justifyContent: 'center', padding: '0.75rem' }}>
                <MdChevronLeft size={24} onClick={() => changeMonth(-1)} />
                <span style={{ fontSize: '1rem' }}>{displayMonth} {displayYear}</span>
                <MdChevronRight size={24} onClick={() => changeMonth(1)} />
              </div>
            </div>

            <div className="input-group">
              <div className="flex-between" style={{ marginBottom: '1rem' }}>
                <span className="section-label" style={{ margin: 0 }}>ALERT THRESHOLD</span>
                <span className="threshold-value">{alertThreshold}%</span>
              </div>
              <div className="slider-card">
                <span className="slider-hint">Receive alert at</span>
                <div className="slider-track">
                  <div className="slider-fill" style={{ width: `${alertThreshold}%` }}></div>
                  <div className="slider-thumb" style={{ left: `${alertThreshold}%` }}></div>
                </div>
                <input
                  type="range" min="0" max="100" value={alertThreshold}
                  onChange={(e) => setAlertThreshold(Number(e.target.value))}
                  style={{ position: 'absolute', opacity: 0, width: '100%', cursor: 'pointer' }}
                />
                <div className="flex-between slider-labels">
                  <span>0%</span>
                  <span>100%</span>
                </div>
              </div>
            </div>

            <button className="btn-primary-large" onClick={handleCreateBudget} disabled={saving}>
              {saving ? <div className="spinner-white"></div> : <><MdCheck size={20} /> Create Budget</>}
            </button>
          </div>
        </div>
      );
    }

    // ─── MANAGE VIEW ────────────────────────────────────────────────────────────
    if (viewState === 'manage') {
      const allocatedSum = manageBudgets.reduce((s, b) => s + (parseFloat(b.budget_amount) || 0), 0);
      return (
        <div className="budget-mobile-view">
          <div className="budget-nav-header border-bottom">
            <button className="text-btn text-muted" onClick={() => setViewState('list')}>Cancel</button>
            <h2>Edit Budgets</h2>
            <button className="text-btn text-primary" onClick={saveManagedBudgets} disabled={saving}>
              {saving ? '...' : 'Save'}
            </button>
          </div>

          <div className="manage-budget-content">
            <div className="manage-banner bg-danger-light">
              <div className="banner-flex">
                <div className="dot dot-danger"></div>
                <span className="banner-label">OVER ALLOCATED</span>
              </div>
              <div className="banner-amount text-danger">
                ₹{allocatedSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>

            {manageBudgets
              .filter(item => item.category !== '__TOTAL__')
              .map((item, index) => {
                const styleObj = getCategoryStyles(item.category);
                const IconComponent = styleObj.icon;
                return (
                  <div key={item.category} className="manage-item-card">
                    <FiMoreVertical size={20} className="drag-handle" />
                    <div className="icon-box-small" style={{ backgroundColor: styleObj.bg, color: styleObj.fg }}>
                      <IconComponent size={16} />
                    </div>
                    <span className="manage-cat-name">{item.category}</span>
                    <div className="manage-input-wrap">
                      <span>₹</span>
                      <input
                        type="number"
                        value={item.budget_amount}
                        onChange={(e) => {
                          const arr = [...manageBudgets];
                          arr[index] = { ...arr[index], budget_amount: e.target.value };
                          setManageBudgets(arr);
                        }}
                        placeholder="0"
                      />
                    </div>
                    <button className="icon-btn-danger" onClick={() => setManageBudgets(manageBudgets.filter((_, i) => i !== index))}>
                      <FiMinusCircle size={22} />
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      );
    }

    // ─── DEFAULT LIST VIEW ───────────────────────────────────────────────────────
    return (
      <div className="budget-mobile-view">
        <div className="budget-scroll-content">
          <div className="budget-hero-card">
            {/* Premium Decorative Overlays */}
            <div className="budget-hero-deco-1" />
            <div className="budget-hero-deco-2" />

            <div className="hero-top-row">
              <div className="hero-date-pill">
                <MdChevronLeft size={20} onClick={() => changeMonth(-1)} />
                <span>{displayMonth} {displayYear}</span>
                <MdChevronRight size={20} onClick={() => changeMonth(1)} />
              </div>
              <div className={`hero-badge ${isTotalOver ? 'bg-danger-light text-danger' : 'bg-warning-light text-warning-strong'}`}>
                {Math.round(totalPercentage)}% Used
              </div>
            </div>

            <div className="hero-main-amount">
              ₹{totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="hero-subline">of ₹{totalLimit.toLocaleString('en-IN')} planned</div>

            <div className="hero-track-container">
              <div className="hero-progress-bg">
                <div
                  className={`hero-progress-fill ${isTotalOver ? 'bg-danger' : 'bg-white'}`}
                  style={{ width: `${Math.min(totalPercentage, 100)}%` }}
                />
              </div>
            </div>

            <div className="hero-footer-row">
              <div className="hero-stat">
                <div className="stat-label">Remaining</div>
                <div className="stat-val">₹{Math.max(0, leftToSpend).toLocaleString('en-IN')}</div>
              </div>
              <div className="hero-stat right">
                <div className="stat-label">Status</div>
                <div className="stat-val">{isTotalOver ? 'Over Budget' : 'On Track'}</div>
              </div>
            </div>
          </div>

          <div className="section-title-row">
            <h3>My Categories</h3>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <button className="text-btn text-primary flex-center" style={{ gap: '4px' }} onClick={() => setViewState('add')}>
                <MdAdd size={18} /> Add
              </button>
              <button className="text-btn text-muted" onClick={openManageModal}>Manage</button>
            </div>
          </div>

          {budgets.length === 0 && (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8', fontWeight: 600 }}>
              No categories planned yet. Tap <strong>Add</strong> to get started.
            </div>
          )}

          {budgets.filter(b => b.category !== '__TOTAL__').map(b => {
            const styleObj = getCategoryStyles(b.category);
            const IconComponent = styleObj.icon;
            const pct = b.budget_amount > 0 ? (b.spent_amount / b.budget_amount) * 100 : 0;
            const isOver = pct > 100;
            const isNearing = pct > 80 && !isOver;
            const remaining = Math.max(0, b.budget_amount - b.spent_amount);

            return (
              <div key={b.category} className="cat-card">
                <div className="cat-top-row">
                  <div className="icon-box-medium" style={{ backgroundColor: styleObj.bg, color: styleObj.fg }}>
                    <IconComponent size={20} />
                  </div>
                  <div className="cat-info-middle">
                    <div className="cat-name">{b.category}</div>
                    <div className="cat-ratio">
                      ₹{Math.round(b.spent_amount).toLocaleString('en-IN')} / ₹{Math.round(b.budget_amount).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="cat-info-right flex-col-right">
                    <div className={`cat-val-right ${isOver ? 'text-danger' : 'text-dark'}`}>
                      {isOver
                        ? `-₹${Math.abs(b.budget_amount - b.spent_amount).toLocaleString('en-IN')}`
                        : `₹${remaining.toLocaleString('en-IN')}`}
                    </div>
                    <div className={`cat-label-right ${isOver ? 'text-danger' : 'text-muted'}`}>
                      {isOver ? 'Over budget' : 'Left'}
                    </div>
                  </div>
                </div>
                {isNearing && <div className="cat-nearing-text">Nearing budget limit</div>}
                <div className="cat-progress-bg">
                  <div
                    className={`cat-progress-fill ${isOver ? 'bg-danger' : isNearing ? 'bg-warning-strong' : 'bg-primary'}`}
                    style={{ width: `${Math.min(pct, 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {renderContent()}

      {/* Category Selection Modal */}
      {showCategoryModal && (
        <div className="budget-category-overlay" onClick={() => setShowCategoryModal(false)}>
          <div className="budget-category-container" onClick={e => e.stopPropagation()}>
            <div className="budget-cat-header">
              <h3>Select Category</h3>
              <button className="budget-cat-close" onClick={() => setShowCategoryModal(false)}>
                <FiX size={20} color="#1E293B" />
              </button>
            </div>
            <div className="budget-cat-grid">
              {ALL_CATEGORIES.map((cat) => {
                const ItemIcon = cat.icon;
                const isSelected = newCat === cat.name;
                return (
                  <div
                    key={cat.name}
                    className={`budget-cat-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setNewCat(cat.name);
                      setShowCategoryModal(false);
                    }}
                  >
                    <div className="budget-cat-iconbox" style={{ backgroundColor: cat.bg }}>
                      <ItemIcon size={24} color={cat.color} />
                    </div>
                    <span className="budget-cat-text">{cat.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default BudgetsCard;
