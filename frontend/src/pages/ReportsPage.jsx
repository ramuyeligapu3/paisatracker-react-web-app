import React, { useState, useEffect, useCallback } from 'react';
import {
  getTransactions,
  getCategories,
  getAccounts,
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
  FiArrowLeft,
  FiArrowRight
} from 'react-icons/fi';
import { toast } from 'react-toastify';
import './ReportsPage.css';

const CURRENCY_SYMBOL = "₹";
const CHART_COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#EF4444", "#06B6D4", "#F97316", "#64748B"];

const ReportsPage = () => {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(null);
  const [totalCount, setTotalCount] = useState(0);

  // Core Data States
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);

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

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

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


  const totalPages = Math.ceil(totalCount / filters.limit);

  return (
    <div className="reports-page dashboard-view">
      <div className="reports-header">
        <div className="header-titles">
          <h1>Financial Reports</h1>
          <p>Analyze and export your spending data with precision.</p>
        </div>
        <div className="export-actions">
          <button className="export-btn csv" onClick={handleExportCsv} disabled={exporting === 'csv'}>
            {exporting === 'csv' ? <div className="spinner" /> : <FiFileText />}
            <span>CSV</span>
          </button>
          <button className="export-btn excel" onClick={handleExportExcel} disabled={exporting === 'excel'}>
            {exporting === 'excel' ? <div className="spinner" /> : <FiTable />}
            <span>Excel Dashboard</span>
          </button>
        </div>
      </div>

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
          <div className="date-input-wrapper">
            <FiCalendar className="filter-icon" />
            <input type="date" name="startDate" value={filters.startDate} onChange={handleFilterChange} />
          </div>
          <span className="date-separator">to</span>
          <div className="date-input-wrapper">
            <FiCalendar className="filter-icon" />
            <input type="date" name="endDate" value={filters.endDate} onChange={handleFilterChange} />
          </div>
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
                Array(filters.limit).fill(0).map((_, i) => (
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

        {/* Pagination UI */}
        {totalCount > 0 && (
          <div className="pagination-footer">
            <div className="pagination-info">
              Showing <span>{(filters.page - 1) * filters.limit + 1}</span> to <span>{Math.min(filters.page * filters.limit, totalCount)}</span> of <span>{totalCount}</span> records
            </div>
            <div className="pagination-controls">
              <button
                className="pag-btn"
                onClick={() => handlePageChange(filters.page - 1)}
                disabled={filters.page === 1}
              >
                &lsaquo;
              </button>

              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (filters.page <= 3) {
                  pageNum = i + 1;
                } else if (filters.page >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = filters.page - 2 + i;
                }

                return (
                  <button
                    key={pageNum}
                    className={`pag-btn ${filters.page === pageNum ? 'active' : ''}`}
                    onClick={() => handlePageChange(pageNum)}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                className="pag-btn"
                onClick={() => handlePageChange(filters.page + 1)}
                disabled={filters.page === totalPages}
              >
                &rsaquo;
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReportsPage;
