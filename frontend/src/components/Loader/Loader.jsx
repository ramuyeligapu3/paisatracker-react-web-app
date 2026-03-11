// frontend/src/components/Loader/Loader.jsx
import React from 'react';
import './Loader.css';

const Loader = ({ message = 'Loading...', fullScreen = true }) => {
  return (
    <div className={`app-loader ${fullScreen ? 'app-loader--fullscreen' : ''}`} role="status" aria-live="polite">
      <div className="app-loader__scene">
        {/* Single smooth spinning arc */}
        <div className="app-loader__ring" />
        {/* Gently breathing center icon */}
        <div className="app-loader__center">
          <span className="app-loader__rupee">₹</span>
        </div>
      </div>

      {/* Paisaatracker wordmark — no gap */}
      <div className="app-loader__brand">
        <span className="app-loader__paisa">Paisaa</span><span className="app-loader__tracker">tracker</span>
      </div>

      {message && <p className="app-loader__message">{message}</p>}
    </div>
  );
};

export default Loader;
