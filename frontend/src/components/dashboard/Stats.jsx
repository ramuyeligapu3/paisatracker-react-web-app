import React, { useState, useEffect, useRef } from "react";
import { MdOutlineArrowCircleDown, MdOutlineArrowCircleUp, MdKeyboardArrowDown, MdVisibility, MdVisibilityOff } from "react-icons/md";

const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€" };

const Stats = ({ summary, currency = "INR", selectedMonth, setSelectedMonth, selectedYear, setSelectedYear }) => {
  const [showBalance, setShowBalance] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  const symbol = CURRENCY_SYMBOLS[currency] || "₹";
  const netBalance = summary?.netBalance || 0;
  const totalIncome = summary?.totalIncome || 0;
  const totalExpenses = summary?.totalExpenses || 0;

  const renderAmount = (amount) => {
    return showBalance ? amount.toLocaleString() : "••••••";
  };

  const months = Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: new Date(0, i).toLocaleString("default", { month: "short" })
  }));

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear + 1 - i);

  const toggleDropdown = (type) => {
    setActiveDropdown(activeDropdown === type ? null : type);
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

        <div className="date-filter-group" ref={dropdownRef}>
          {/* Custom Month Dropdown */}
          <div className="custom-dropdown-container">
            <div className={`custom-dropdown-trigger ${activeDropdown === 'month' ? 'active' : ''}`} onClick={() => toggleDropdown('month')}>
              <span>{months.find(m => m.value === selectedMonth)?.label}</span>
              <MdKeyboardArrowDown className="dropdown-arrow" />
            </div>
            {activeDropdown === 'month' && (
              <div className="custom-dropdown-menu month-menu">
                {months.map(m => (
                  <div 
                    key={m.value} 
                    className={`dropdown-item ${selectedMonth === m.value ? 'selected' : ''}`}
                    onClick={() => { setSelectedMonth(m.value); setActiveDropdown(null); }}
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Year Dropdown */}
          <div className="custom-dropdown-container">
            <div className={`custom-dropdown-trigger ${activeDropdown === 'year' ? 'active' : ''}`} onClick={() => toggleDropdown('year')}>
              <span>{selectedYear}</span>
              <MdKeyboardArrowDown className="dropdown-arrow" />
            </div>
            {activeDropdown === 'year' && (
              <div className="custom-dropdown-menu year-menu">
                {years.map(y => (
                  <div 
                    key={y} 
                    className={`dropdown-item ${selectedYear === y ? 'selected' : ''}`}
                    onClick={() => { setSelectedYear(y); setActiveDropdown(null); }}
                  >
                    {y}
                  </div>
                ))}
              </div>
            )}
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
