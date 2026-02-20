// frontend/src/pages/transactions/TransactionForm.jsx
import React from 'react';
import './TransactionForm.css';

function TransactionForm({ show, onClose, formData, onChange, onSave, type, categories, accounts }) {
  if (!show) return null;

  // Helper to format date as YYYY-MM-DD string for input[type=date]
  const formatDateToISO = (date) => {
    if (!date) return '';
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [errors, setErrors] = React.useState({});

  const validate = () => {
    let newErrors = {};
    if (!formData.description) newErrors.description = 'Description is required';
    if (!formData.amount || Number(formData.amount) === 0) newErrors.amount = 'Amount must be non-zero';
    if (!formData.date) newErrors.date = 'Date is required';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (validate()) {
      onSave();
    }
  };

  return (
    <div className="modal__overlay">
      <div className="modal__content">
        <h3>{type === 'add' ? 'Add New Transaction' : 'Edit Transaction'}</h3>

        <div className="modal__form">
          <div className="modal__form-group">
            <label className="modal__label">Date</label>
            <input
              type="date"
              name="date"
              value={formatDateToISO(formData.date)}
              onChange={(e) => {
                onChange(e);
                if (errors.date) setErrors({ ...errors, date: null });
              }}
              className={`modal__input ${errors.date ? 'error' : ''}`}
            />
            {errors.date && <span className="modal__error-text">{errors.date}</span>}
          </div>

          <div className="modal__form-group">
            <label className="modal__label">Description</label>
            <input
              type="text"
              name="description"
              value={formData.description}
              onChange={(e) => {
                onChange(e);
                if (errors.description) setErrors({ ...errors, description: null });
              }}
              placeholder="Description"
              className={`modal__input ${errors.description ? 'error' : ''}`}
            />
            {errors.description && <span className="modal__error-text">{errors.description}</span>}
          </div>

          <div className="modal__form-group">
            <label className="modal__label">Category</label>
            <select
              name="category"
              value={formData.category}
              onChange={onChange}
              className="modal__input"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="modal__form-group">
            <label className="modal__label">Account</label>
            <select
              name="account"
              value={formData.account}
              onChange={onChange}
              className="modal__input"
            >
              {accounts.map((acc) => (
                <option key={acc} value={acc}>{acc}</option>
              ))}
            </select>
          </div>

          <div className="modal__form-group">
            <label className="modal__label">Amount (₹)</label>
            <input
              type="number"
              name="amount"
              value={formData.amount}
              onChange={(e) => {
                onChange(e);
                if (errors.amount) setErrors({ ...errors, amount: null });
              }}
              placeholder="0.00"
              className={`modal__input ${errors.amount ? 'error' : ''}`}
            />
            {errors.amount && <span className="modal__error-text">{errors.amount}</span>}
          </div>

          <div className="modal__actions">
            <button className="modal__btn modal__btn--primary" onClick={handleSave}>
              Save
            </button>
            <button className="modal__btn modal__btn--cancel" onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TransactionForm;
