// frontend/src/components/dashboard/Stats.jsx
import React from "react";
import { MdOutlineArrowCircleDown, MdOutlineArrowCircleUp, MdKeyboardArrowDown } from "react-icons/md";

const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€" };

const Stats = ({ summary, currency = "INR", selectedMonth, setSelectedMonth, selectedYear, setSelectedYear }) => {
  const symbol = CURRENCY_SYMBOLS[currency] || "₹";
  const netBalance = summary?.netBalance || 0;
  const totalIncome = summary?.totalIncome || 0;
  const totalExpenses = summary?.totalExpenses || 0;

  return (
    <div className="stats-hero-card">
      <div className="hero-header-row">
        <div className="hero-balance-label">Total Balance</div>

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
        {symbol} {netBalance.toLocaleString()}
      </div>

      <div className="hero-stats-row">
        <div className="hero-stat-box">
          <div className="hero-stat-icon bg-income">
            <MdOutlineArrowCircleDown size={20} color="#FFFFFF" />
          </div>
          <div>
            <div className="hero-stat-label">Income</div>
            <div className="hero-stat-amount">{symbol} {totalIncome.toLocaleString()}</div>
          </div>
        </div>

        <div className="hero-stat-box text-right">
          <div className="hero-stat-icon bg-expense">
            <MdOutlineArrowCircleUp size={20} color="#FFFFFF" />
          </div>
          <div>
            <div className="hero-stat-label">Expense</div>
            <div className="hero-stat-amount">{symbol} {Math.abs(totalExpenses).toLocaleString()}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Stats;
