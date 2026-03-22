// frontend/src/components/dashboard/Stats.jsx
import React, { useState } from "react";
import { MdOutlineArrowCircleDown, MdOutlineArrowCircleUp, MdKeyboardArrowDown, MdVisibility, MdVisibilityOff } from "react-icons/md";

const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€" };

const Stats = ({ summary, currency = "INR", selectedMonth, setSelectedMonth, selectedYear, setSelectedYear }) => {
  const [showBalance, setShowBalance] = useState(false);
  const symbol = CURRENCY_SYMBOLS[currency] || "₹";
  const netBalance = summary?.netBalance || 0;
  const totalIncome = summary?.totalIncome || 0;
  const totalExpenses = summary?.totalExpenses || 0;

  const renderAmount = (amount) => {
    return showBalance ? amount.toLocaleString() : "••••••";
  };

  return (
    <div className="stats-hero-card">
      {/* Premium Decorative Overlays */}
      <div className="hero-deco-circle-1" />
      <div className="hero-deco-circle-2" />

      <div className="hero-header-row">
        <div className="hero-balance-label" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          Total Balance
          <button 
            onClick={() => setShowBalance(!showBalance)}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: 'rgba(255,255,255,0.7)', 
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: 0
            }}
          >
            {showBalance ? <MdVisibility size={18} /> : <MdVisibilityOff size={18} />}
          </button>
        </div>

        <div className="date-filter-group">
          <div className="date-filter-select-wrapper">
            <select className="date-filter-select" value={selectedMonth} onChange={(e) => setSelectedMonth(+e.target.value)}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>{new Date(0, i).toLocaleString("default", { month: "short" })}</option>
              ))}
            </select>
            <MdKeyboardArrowDown className="date-filter-icon" />
          </div>
          <div className="date-filter-select-wrapper">
            <select className="date-filter-select" value={selectedYear} onChange={(e) => setSelectedYear(+e.target.value)}>
              {Array.from({ length: 6 }, (_, i) => {
                const year = new Date().getFullYear() + 1 - i;
                return <option key={year} value={year}>{year}</option>;
              })}
            </select>
            <MdKeyboardArrowDown className="date-filter-icon" />
          </div>
        </div>
      </div>

      <div className="hero-balance-value">
        {symbol} {renderAmount(netBalance)}
      </div>

      <div className="hero-stats-row">
        <div className="hero-stat-box">
          <div className="hero-stat-icon bg-income">
            <MdOutlineArrowCircleDown size={20} color="#FFFFFF" />
          </div>
          <div>
            <div className="hero-stat-label">Income</div>
            <div className="hero-stat-amount">{symbol} {renderAmount(totalIncome)}</div>
          </div>
        </div>

        <div className="hero-stat-box text-right">
          <div className="hero-stat-icon bg-expense">
            <MdOutlineArrowCircleUp size={20} color="#FFFFFF" />
          </div>
          <div>
            <div className="hero-stat-label">Expense</div>
            <div className="hero-stat-amount">{symbol} {renderAmount(Math.abs(totalExpenses))}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Stats;
