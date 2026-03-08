import React, { useState, useEffect } from 'react';
import { FiArrowLeft, FiChevronRight, FiCalendar, FiCreditCard, FiFileText, FiX, FiCheckCircle } from 'react-icons/fi';
import { MdPayments, MdRestaurant, MdLocalGroceryStore, MdHome, MdDirectionsCar, MdLocalGasStation, MdShoppingBag, MdReceipt, MdMovie, MdLocalHospital, MdSchool, MdTrendingUp, MdOutlineMoreHoriz } from 'react-icons/md';
import './TransactionForm.css';

const CATEGORIES_FULL = [
  { name: "Food & Dining", icon: MdRestaurant, color: "#F97316", bg: "#FFF7ED" },
  { name: "Groceries", icon: MdLocalGroceryStore, color: "#F59E0B", bg: "#FFFBEB" },
  { name: "Housing/Rent", icon: MdHome, color: "#4F46E5", bg: "#EEF2FF" },
  { name: "Transportation", icon: MdDirectionsCar, color: "#EF4444", bg: "#FEF2F2" },
  { name: "Fuel", icon: MdLocalGasStation, color: "#F97316", bg: "#FFF7ED" },
  { name: "Income", icon: MdPayments, color: "#10B981", bg: "#F0FDF4" },
  { name: "Entertainment", icon: MdMovie, color: "#0D9488", bg: "#F0FDFA" },
  { name: "Bills & Utilities", icon: MdReceipt, color: "#2563EB", bg: "#EFF6FF" },
  { name: "Shopping", icon: MdShoppingBag, color: "#E11D48", bg: "#FFF1F2" },
  { name: "Healthcare", icon: MdLocalHospital, color: "#E11D48", bg: "#FFF1F2" },
  { name: "Education", icon: MdSchool, color: "#7C3AED", bg: "#F5F3FF" },
  { name: "Savings", icon: MdTrendingUp, color: "#0EA5E9", bg: "#F0F9FF" },
  { name: "Other", icon: MdOutlineMoreHoriz, color: "#6B7280", bg: "#F3F4F6" }
];

function TransactionForm({ show, onClose, formData, onChange, onSave, type, categories, accounts }) {
  if (!show) return null;

  const [txType, setTxType] = useState('expense');
  const [localAmount, setLocalAmount] = useState('');
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (show) {
      // Initialize state when opened
      const amountVal = parseFloat(formData.amount || 0);
      if (type === 'edit') {
        setTxType(amountVal < 0 || formData.type === 'expense' ? 'expense' : 'income');
        setLocalAmount(Math.abs(amountVal) === 0 ? '' : String(Math.abs(amountVal)));
      } else {
        setTxType('expense');
        setLocalAmount('');
      }
      setErrors({});
    }
  }, [show, type, formData.id]);

  const handleLocalChange = (name, value) => {
    onChange({ target: { name, value } });
    if (errors[name]) {
      setErrors({ ...errors, [name]: null });
    }
  };

  const handleAmountChange = (e) => {
    const val = e.target.value.replace(/[^0-9.]/g, '');
    setLocalAmount(val);
    if (errors.amount) setErrors({ ...errors, amount: null });
  };

  const validate = () => {
    let newErrors = {};
    if (!localAmount || parseFloat(localAmount) <= 0) newErrors.amount = 'Enter a valid amount';
    if (!formData.date) newErrors.date = 'Date is required';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const onFinalSave = () => {
    if (validate()) {
      const parsedAmount = parseFloat(localAmount);
      const finalAmount = txType === 'expense' ? -Math.abs(parsedAmount) : Math.abs(parsedAmount);

      onSave({ amount: String(finalAmount) });
    }
  };

  // Helper formatting for date
  const formatDateToISO = (dateStr) => {
    if (!dateStr) return new Date().toISOString().split('T')[0];
    try {
      return new Date(dateStr).toISOString().split('T')[0];
    } catch {
      return new Date().toISOString().split('T')[0];
    }
  };

  const cycleAccount = () => {
    if (!accounts || accounts.length === 0) return;
    const currentIndex = accounts.indexOf(formData.account);
    const nextIndex = (currentIndex + 1) % accounts.length;
    handleLocalChange('account', accounts[nextIndex]);
  };

  const catObj = CATEGORIES_FULL.find(c => c.name === formData.category) || CATEGORIES_FULL[12];
  const IconComponent = catObj.icon;

  return (
    <>
      <div className="tx-modal-overlay">
        <div className="tx-modal-container">
          {/* Header */}
          <div className="tx-modal-header">
            <button className="tx-back-btn" onClick={onClose}>
              <span style={{ fontSize: '24px', fontWeight: 'bold', color: '#1E232C' }}>←</span>
            </button>
            <h2 className="tx-header-title">{type === 'add' ? 'Add' : 'Edit'} Transaction</h2>
            <div style={{ width: 40 }} />
          </div>

          <div className="tx-scroll-content">
            {/* Amount Section */}
            <div className="tx-amount-section">
              <span className="tx-amount-label">Enter Amount</span>
              <div className="tx-amount-input-box">
                <span className="tx-currency-symbol">₹</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className={`tx-amount-input ${errors.amount ? 'tx-error' : ''}`}
                  placeholder="0.00"
                  value={localAmount}
                  onChange={handleAmountChange}
                  autoFocus={type === 'add'}
                />
              </div>
            </div>

            {/* Type Selector */}
            <div className="tx-type-selector">
              <button
                className={`tx-type-btn ${txType === 'expense' ? 'active' : ''}`}
                onClick={() => setTxType('expense')}
              >
                Expense
              </button>
              <button
                className={`tx-type-btn ${txType === 'income' ? 'active' : ''}`}
                onClick={() => setTxType('income')}
              >
                Income
              </button>
            </div>

            <h4 className="tx-section-header">Transaction Details</h4>

            <div className="tx-rows-container">
              {/* Category Row */}
              <div className="tx-selectable-row cursor-pointer" onClick={() => setShowCategoryModal(true)}>
                <div className="tx-row-icon" style={{ backgroundColor: catObj.bg }}>
                  <IconComponent size={20} color={catObj.color} />
                </div>
                <div className="tx-row-label">Category</div>
                <div className="tx-row-value-group">
                  <span className="tx-row-value">{formData.category || 'Select Category'}</span>
                  <FiChevronRight size={18} color="#A0AEC0" />
                </div>
              </div>

              {/* Date Row */}
              <div className="tx-selectable-row">
                <div className="tx-row-icon" style={{ backgroundColor: '#FFF7ED' }}>
                  <FiCalendar size={20} color="#F97316" />
                </div>
                <div className="tx-row-label">Date</div>
                <div className="tx-row-value-group">
                  <input
                    type="date"
                    className="tx-native-date-input"
                    value={formatDateToISO(formData.date)}
                    onChange={(e) => handleLocalChange('date', e.target.value)}
                  />
                </div>
              </div>

              {/* Account Row */}
              <div className="tx-selectable-row cursor-pointer" onClick={cycleAccount}>
                <div className="tx-row-icon" style={{ backgroundColor: '#FAF5FF' }}>
                  <FiCreditCard size={20} color="#9333EA" />
                </div>
                <div className="tx-row-label">Account</div>
                <div className="tx-row-value-group">
                  <span className="tx-row-value">{formData.account || 'Select Account'}</span>
                  <FiChevronRight size={18} color="#A0AEC0" />
                </div>
              </div>

              {/* Note Row */}
              <div className="tx-selectable-row tx-input-row">
                <div className="tx-row-icon" style={{ backgroundColor: '#ECFDF5' }}>
                  <FiFileText size={20} color="#10B981" />
                </div>
                <div className="tx-row-label" style={{ flex: 0, minWidth: '60px' }}>Note</div>
                <input
                  type="text"
                  className={`tx-note-input ${errors.description ? 'tx-error-text' : ''}`}
                  placeholder="Add note..."
                  value={formData.description}
                  onChange={(e) => handleLocalChange('description', e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="tx-modal-footer">
            <button className="tx-save-btn" onClick={onFinalSave}>
              {type === 'add' ? 'Save Transaction' : 'Update Transaction'}
            </button>
          </div>
        </div>
      </div>

      {/* Category Selection Modal */}
      {showCategoryModal && (
        <div className="tx-category-overlay" onClick={() => setShowCategoryModal(false)}>
          <div className="tx-category-container" onClick={e => e.stopPropagation()}>
            <div className="tx-cat-header">
              <h3>Select Category</h3>
              <button className="tx-cat-close" onClick={() => setShowCategoryModal(false)}>
                <FiX size={20} color="#1E232C" />
              </button>
            </div>
            <div className="tx-cat-grid">
              {CATEGORIES_FULL.map((cat) => {
                const ItemIcon = cat.icon;
                const isSelected = formData.category === cat.name;
                return (
                  <div
                    key={cat.name}
                    className={`tx-cat-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      handleLocalChange('category', cat.name);
                      setShowCategoryModal(false);
                    }}
                  >
                    <div className="tx-cat-iconbox" style={{ backgroundColor: cat.bg }}>
                      <ItemIcon size={24} color={cat.color} />
                    </div>
                    <span className="tx-cat-text">{cat.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default TransactionForm;
