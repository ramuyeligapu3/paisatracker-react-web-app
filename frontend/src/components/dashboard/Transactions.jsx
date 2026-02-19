// frontend/src/components/dashboard/Transactions.jsx
import React from "react";

const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };

const Transactions = ({ transactions, currency = "INR" }) => {
  const symbol = CURRENCY_SYMBOLS[currency] || currency;

  return (
    <div className="transactions">
      <div className="section-title">Recent Transactions</div>
      {transactions.length > 0 ? (
        transactions.map((t, index) => (
          <div key={t.id || index} className="transaction">
            <div className="transaction-details">
              <div className="transaction-name">{t.description}</div>
              <div className="transaction-date">{new Date(t.date).toLocaleDateString()}</div>
            </div>
            <div className={`transaction-amount ${t.amount < 0 ? 'text-danger' : 'text-success'}`}>
              {t.amount < 0 ? `-${symbol}${Math.abs(t.amount).toLocaleString()}` : `+${symbol}${t.amount.toLocaleString()}`}
            </div>
          </div>
        ))
      ) : (
        <div className="dashboard-empty-text">No recent transactions</div>
      )}
    </div>
  );
};

export default Transactions;
