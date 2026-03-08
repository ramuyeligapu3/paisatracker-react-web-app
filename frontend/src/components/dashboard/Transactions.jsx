// frontend/src/components/dashboard/Transactions.jsx
import React from "react";
import {
  MdRestaurant,
  MdLocalGroceryStore,
  MdHome,
  MdDirectionsCar,
  MdLocalGasStation,
  MdFlight,
  MdReceipt,
  MdMovie,
  MdShoppingBag,
  MdLocalHospital,
  MdSchool,
  MdPayments,
  MdTrendingUp,
  MdMoreHoriz
} from "react-icons/md";

const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };

const getCategoryStyles = (category) => {
  const cat = category?.toLowerCase() || '';
  if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant')) {
    return { bg: '#FEF3C7', fg: '#F59E0B', icon: MdRestaurant };
  }
  if (cat.includes('grocer')) {
    return { bg: '#ECFCCB', fg: '#84CC16', icon: MdLocalGroceryStore };
  }
  if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
    return { bg: '#DBEAFE', fg: '#3B82F6', icon: MdHome };
  }
  if (cat.includes('transport') || cat.includes('car')) {
    return { bg: '#EDE9FE', fg: '#8B5CF6', icon: MdDirectionsCar };
  }
  if (cat.includes('fuel') || cat.includes('gas')) {
    return { bg: '#FFE4E6', fg: '#F43F5E', icon: MdLocalGasStation };
  }
  if (cat.includes('travel')) {
    return { bg: '#FFEDD5', fg: '#F97316', icon: MdFlight };
  }
  if (cat.includes('utilit') || cat.includes('bill')) {
    return { bg: '#E0F2FE', fg: '#0284C7', icon: MdReceipt };
  }
  if (cat.includes('entertain') || cat.includes('movie')) {
    return { bg: '#FCE7F3', fg: '#EC4899', icon: MdMovie };
  }
  if (cat.includes('shop')) {
    return { bg: '#CCFBF1', fg: '#14B8A6', icon: MdShoppingBag };
  }
  if (cat.includes('health') || cat.includes('medical')) {
    return { bg: '#D1FAE5', fg: '#10B981', icon: MdLocalHospital };
  }
  if (cat.includes('educat')) {
    return { bg: '#FEF9C3', fg: '#EAB308', icon: MdSchool };
  }
  if (cat.includes('salary') || cat.includes('income')) {
    return { bg: '#E0E7FF', fg: '#6366F1', icon: MdPayments };
  }
  if (cat.includes('invest')) {
    return { bg: '#F3E8FF', fg: '#A855F7', icon: MdTrendingUp };
  }
  return { bg: '#F3F4F6', fg: '#6B7280', icon: MdMoreHoriz };
};

const Transactions = ({ transactions, currency = "INR" }) => {
  const symbol = CURRENCY_SYMBOLS[currency] || currency;

  return (
    <div className="transactions">
      <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', marginTop: '1rem' }}>
        <div className="section-title" style={{ marginBottom: 0 }}>Recent Activity</div>
        <a href="/transactions" style={{ color: 'var(--primary-color)', fontWeight: 600, fontSize: '0.9rem' }}>See All</a>
      </div>
      {transactions.length > 0 ? (
        transactions.map((t, index) => {
          const styleConfig = getCategoryStyles(t.category_name || t.category);
          const IconComponent = styleConfig.icon;
          const isIncome = t.type === 'income' || t.amount > 0;

          return (
            <div key={t.id || index} className="transaction">
              <div className="transaction-left">
                <div className="transaction-icon-bg" style={{ backgroundColor: styleConfig.bg }}>
                  <IconComponent size={20} color={styleConfig.fg} />
                </div>
                <div className="transaction-details">
                  <div className="transaction-name">{t.description || t.title || t.category_name || 'Transaction'}</div>
                  <div className="transaction-date">{new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                </div>
              </div>

              <div className="transaction-right">
                <div className="transaction-amount" style={{ color: isIncome ? 'var(--success-color)' : 'var(--text-color)' }}>
                  {isIncome ? '+' : '-'} {symbol}{Math.abs(t.amount).toLocaleString()}
                </div>
                <div className="transaction-category">{t.category_name || t.category}</div>
              </div>
            </div>
          );
        })
      ) : (
        <div className="dashboard-empty-text">No recent transactions</div>
      )}
    </div>
  );
};

export default Transactions;
