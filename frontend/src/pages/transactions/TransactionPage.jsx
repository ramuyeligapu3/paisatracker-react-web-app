// frontend/src/pages/transactions/TransactionPage.jsx
import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from 'react-router-dom';
import TransactionForm from "./TransactionForm";
import Toast from "../../components/Toast";
import { FiSearch, FiX, FiArrowLeft, FiEdit2, FiTrash2, FiFileText, FiAlertTriangle, FiPlus } from "react-icons/fi";
import { MdOutlineMoreHoriz, MdPayments, MdRestaurant, MdLocalGroceryStore, MdHome, MdDirectionsCar, MdLocalGasStation, MdShoppingBag, MdReceipt, MdMovie, MdLocalHospital, MdSchool, MdTrendingUp, MdOutlineChevronRight } from "react-icons/md";
import "./TransactionPage.css";
import {
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getCategories,
  getAccounts,
} from "../../apis/transactionApi";

const DEFAULT_CATEGORIES = ["Food & Dining", "Income", "Transportation", "Entertainment", "Bills & Utilities"];
const DEFAULT_ACCOUNTS = ["Checking Account", "Savings Account", "Credit Card"];

const getCategoryStyles = (category) => {
  const cat = category?.toLowerCase() || '';
  if (cat.includes('income') || cat.includes('salary')) return { bg: '#F0FDF4', color: '#10B981', icon: MdPayments };
  if (cat.includes('food') || cat.includes('din') || cat.includes('restaur')) return { bg: '#FFF7ED', color: '#F97316', icon: MdRestaurant };
  if (cat.includes('grocer')) return { bg: '#FFFBEB', color: '#F59E0B', icon: MdLocalGroceryStore };
  if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) return { bg: '#EEF2FF', color: '#4F46E5', icon: MdHome };
  if (cat.includes('transport') || cat.includes('car') || cat.includes('taxi')) return { bg: '#FEF2F2', color: '#EF4444', icon: MdDirectionsCar };
  if (cat.includes('fuel') || cat.includes('gas')) return { bg: '#FFF7ED', color: '#F97316', icon: MdLocalGasStation };
  if (cat.includes('shop') || cat.includes('cloth')) return { bg: '#FFF1F2', color: '#E11D48', icon: MdShoppingBag };
  if (cat.includes('bill') || cat.includes('utilit') || cat.includes('phone')) return { bg: '#EFF6FF', color: '#2563EB', icon: MdReceipt };
  if (cat.includes('entertain') || cat.includes('mov') || cat.includes('game')) return { bg: '#F0FDFA', color: '#0D9488', icon: MdMovie };
  if (cat.includes('health') || cat.includes('med') || cat.includes('doctor')) return { bg: '#FFF1F2', color: '#E11D48', icon: MdLocalHospital };
  if (cat.includes('edu') || cat.includes('school')) return { bg: '#F5F3FF', color: '#7C3AED', icon: MdSchool };
  if (cat.includes('save') || cat.includes('invest')) return { bg: '#F0F9FF', color: '#0EA5E9', icon: MdTrendingUp };
  return { bg: '#F9FAFB', color: '#6B7280', icon: MdOutlineMoreHoriz };
};

const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });
};

function TransactionsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);

  // Pagination & Lazy Loading
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const observerTarget = React.useRef(null);

  const [categoryOptions, setCategoryOptions] = useState(DEFAULT_CATEGORIES);
  const [accountOptions, setAccountOptions] = useState(DEFAULT_ACCOUNTS);

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [modalType, setModalType] = useState("add");
  const [transactionForm, setTransactionForm] = useState({ date: "", description: "", category: DEFAULT_CATEGORIES[0], account: DEFAULT_ACCOUNTS[0], amount: "" });

  const [selectedTx, setSelectedTx] = useState(null); // Powers the Receipt Detail Modal
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState({ show: false, message: "", type: "success" });
  const showToastMsg = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: "", type: "" }), 3000);
  };

  const fetchTransactionsList = useCallback(async (pageNum = 1) => {
    try {
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);

      const userId = localStorage.getItem("userId");
      if (!userId) {
        showToastMsg("User not logged in", "error");
        return;
      }

      const params = {
        userId,
        search: searchQuery,
        limit: 15,
        page: pageNum
      };

      const response = await getTransactions(params);
      const data = response.data || response;
      const newTxs = Array.isArray(data.transactions) ? data.transactions : [];

      if (pageNum === 1) {
        setTransactions(newTxs);
      } else {
        setTransactions(prev => [...prev, ...newTxs]);
      }

      setHasMore(newTxs.length === 15);
      setPage(pageNum);
    } catch (err) {
      console.error("Error fetching transactions:", err);
    } finally {
      if (pageNum === 1) setLoading(false);
      else setLoadingMore(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [catRes, accRes] = await Promise.all([getCategories(), getAccounts()]);
        if (catRes?.success && Array.isArray(catRes.data)) setCategoryOptions(catRes.data);
        if (accRes?.success && Array.isArray(accRes.data)) setAccountOptions(accRes.data);
      } catch { }
    };
    if (localStorage.getItem("userId")) loadOptions();
  }, []);

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchTransactionsList(1);
    }, 400);
    return () => clearTimeout(timeoutId);
  }, [searchQuery, fetchTransactionsList]);

  // Infinite Scroll Observer
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) {
          fetchTransactionsList(page + 1);
        }
      },
      { threshold: 0.1 }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, page, fetchTransactionsList]);

  // Handle cross-page navigation requests to open Add Modal
  useEffect(() => {
    if (location.state?.openAddModal) {
      setModalType("add");
      setTransactionForm({ date: new Date().toISOString().split('T')[0], description: "", category: categoryOptions[0] || DEFAULT_CATEGORIES[0], account: accountOptions[0] || DEFAULT_ACCOUNTS[0], amount: "" });
      setShowFormModal(true);

      // Clear the state so refreshing the page doesn't pop the modal again
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state?.openAddModal, categoryOptions, accountOptions, navigate, location.pathname]);

  // Form Handlers
  const openAddModal = () => {
    setModalType("add");
    setTransactionForm({ date: new Date().toISOString().split('T')[0], description: "", category: categoryOptions[0] || DEFAULT_CATEGORIES[0], account: accountOptions[0] || DEFAULT_ACCOUNTS[0], amount: "" });
    setShowFormModal(true);
  };

  const openEditModal = (transaction) => {
    if (selectedTx) setSelectedTx(null); // Close receipt if open
    setModalType("edit");
    setTransactionForm({
      date: transaction.date?.substring(0, 10) || "",
      description: transaction.description || "",
      category: transaction.category || categoryOptions[0],
      account: transaction.account || accountOptions[0],
      amount: transaction.amount?.toString() || "",
      id: transaction.id
    });
    setShowFormModal(true);
  };

  const closeFormModal = () => {
    setShowFormModal(false);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setTransactionForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async (overrides = {}) => {
    try {
      const userId = localStorage.getItem("userId");
      const finalData = { ...transactionForm, ...overrides };
      const formatted = { ...finalData, amount: parseFloat(finalData.amount), user_id: userId };

      if (modalType === "add") {
        await createTransaction(formatted);
        showToastMsg("Transaction added successfully");
      } else {
        await updateTransaction(transactionForm.id, formatted);
        showToastMsg("Transaction updated successfully");
      }
      closeFormModal();
      await fetchTransactionsList(1);
    } catch (err) {
      console.error("Error saving:", err);
      showToastMsg("Error saving transaction", "error");
    }
  };

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    try {
      await deleteTransaction(selectedTx.id);
      showToastMsg("Transaction deleted");
      setDeleteModalVisible(false);
      setSelectedTx(null);
      await fetchTransactionsList(1);
    } catch (err) {
      console.error("Error deleting:", err);
      showToastMsg("Error deleting transaction", "error");
    } finally {
      setDeleting(false);
    }
  };

  const renderTransactionCard = (item) => {
    const config = getCategoryStyles(item.category_name || item.category);
    const isIncome = item.type === 'income' || item.amount > 0;
    const absAmount = Math.abs(item.amount || 0);
    const IconComponent = config.icon;

    return (
      <div key={item.id} className="transaction-card" onClick={() => setSelectedTx(item)}>
        <div className="card-icon-box" style={{ backgroundColor: config.bg }}>
          <IconComponent size={22} color={config.color} />
        </div>
        <div className="card-details">
          <div className="card-title">{item.description || item.category || 'Transaction'}</div>
          <div className="card-date">
            {new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} • {item.category || 'Other'}
          </div>
        </div>
        <div className="card-amount-box">
          <span className="card-amount" style={{ color: isIncome ? '#2ABB8C' : '#1E232C' }}>
            {isIncome ? '+' : '-'}₹{absAmount.toLocaleString('en-IN')}
          </span>
          <MdOutlineChevronRight size={18} className="card-chevron" />
        </div>
      </div>
    );
  };

  return (
    <div className="transactions-page">
      {/* Header */}
      <div className="transaction-header">
        <div className="header-left">
          <button className="back-btn" onClick={() => navigate(-1)}>
            <span style={{ fontSize: '24px', fontWeight: 'bold', color: '#1E232C' }}>←</span>
          </button>
          <h2>Transaction History</h2>
        </div>
      </div>

      {/* Search Bar */}
      <div className="search-container">
        <FiSearch size={20} color="#8E8E93" />
        <input
          type="text"
          className="search-input"
          placeholder="Search transactions..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery.length > 0 && (
          <FiX size={20} color="#8E8E93" style={{ cursor: 'pointer' }} onClick={() => setSearchQuery('')} />
        )}
      </div>

      {/* List */}
      {!loading && transactions.length === 0 ? (
        <div className="empty-state">
          <FiFileText size={60} color="#E5E7EB" />
          <div className="empty-title">No History Found</div>
          <div>Your transactions will appear here.</div>
        </div>
      ) : (
        <div className="transaction-list">
          {transactions.map(renderTransactionCard)}

          {/* Lazy Loading Sentinel */}
          {hasMore && (
            <div ref={observerTarget} style={{ padding: '20px', textAlign: 'center', color: '#8E8E93', fontSize: '14px', marginBottom: '80px' }}>
              {loadingMore && "Loading more..."}
            </div>
          )}
          {!hasMore && transactions.length > 0 && (
            <div style={{ padding: '20px', textAlign: 'center', color: '#CBD5E1', fontSize: '13px', marginBottom: '80px' }}>
              End of history
            </div>
          )}
        </div>
      )}

      {/* Receipt Details Modal */}
      {selectedTx && !deleteModalVisible && (
        <div className="receipt-modal-overlay" onClick={() => setSelectedTx(null)}>
          <div className="receipt-card" onClick={e => e.stopPropagation()}>
            <button className="close-receipt-btn" onClick={() => setSelectedTx(null)}>
              <span style={{ fontSize: '20px', fontWeight: 'bold' }}>✕</span>
            </button>
            <div className="receipt-dashed-line" style={{ position: 'absolute', top: 0, height: 4, width: 80, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, background: '#E6E8EB' }} />

            {(() => {
              const config = getCategoryStyles(selectedTx.category);
              const isExpense = selectedTx.type === 'expense' || (selectedTx.amount < 0);
              const absAmount = Math.abs(selectedTx.amount || 0);
              const IconComponent = config.icon;

              return (
                <>
                  <div className="receipt-icon-container" style={{ backgroundColor: config.bg }}>
                    <IconComponent size={36} color={config.color} />
                  </div>
                  <div className="receipt-category-label">{selectedTx.category || 'Other'}</div>
                  <div className="receipt-amount" style={{ color: isExpense ? '#1E232C' : '#2ABB8C' }}>
                    {isExpense ? '-' : '+'}₹{absAmount.toLocaleString('en-IN')}
                  </div>
                  <div className="receipt-title">{selectedTx.description || 'No Description'}</div>

                  <div className="receipt-dashed-line"></div>

                  <div className="receipt-details-grid">
                    <div className="receipt-detail-item">
                      <span className="receipt-detail-label">DATE & TIME</span>
                      <span className="receipt-detail-value">{formatDate(selectedTx.date)}</span>
                    </div>
                    <div className="receipt-detail-item">
                      <span className="receipt-detail-label">PAYMENT METHOD</span>
                      <span className="receipt-detail-value">{selectedTx.account || 'Main Wallet'}</span>
                    </div>
                    <div className="receipt-detail-item">
                      <span className="receipt-detail-label">STATUS</span>
                      <div className="receipt-status-row">
                        <div className="status-dot"></div>
                        <span className="status-text">Completed</span>
                      </div>
                    </div>
                  </div>

                  <div className="receipt-action-row">
                    <button className="receipt-edit-btn" onClick={() => openEditModal(selectedTx)}>
                      <FiEdit2 size={18} /> Edit Details
                    </button>
                    <button className="receipt-delete-btn" onClick={() => setDeleteModalVisible(true)}>
                      <FiTrash2 size={18} /> Delete
                    </button>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalVisible && (
        <div className="receipt-modal-overlay">
          <div className="delete-modal-content">
            <div className="modal-icon-container">
              <FiAlertTriangle size={36} color="#FF3B30" />
            </div>
            <h3>Delete Transaction?</h3>
            <p>Are you sure you want to delete this transaction? This action cannot be undone.</p>
            <div className="modal-actions">
              <button className="modal-cancel-btn" onClick={() => setDeleteModalVisible(false)} disabled={deleting}>Cancel</button>
              <button className="modal-confirm-btn" onClick={handleDeleteConfirm} disabled={deleting}>
                {deleting ? '...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Add/Edit Form */}
      <TransactionForm
        show={showFormModal}
        onClose={closeFormModal}
        formData={transactionForm}
        onChange={handleFormChange}
        onSave={handleSave}
        type={modalType}
        categories={categoryOptions}
        accounts={accountOptions}
      />

      <Toast show={toast.show} message={toast.message} type={toast.type} />
    </div>
  );
}

export default TransactionsPage;
