import React from 'react';
import ReactDOM from 'react-dom';
import './Toast.css';

function Toast({ message, show, type = 'success' }) {
  if (!show) return null;

  return ReactDOM.createPortal(
    <div className={`toast toast-${type}`}>
      {message}
    </div>,
    document.body
  );
}

export default Toast;
