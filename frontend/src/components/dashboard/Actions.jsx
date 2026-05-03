// frontend/src/components/dashboard/Actions.jsx
import React from "react";
import { MdAutoAwesome, MdPieChart, MdListAlt, MdAnalytics } from "react-icons/md";
import { useNavigate } from "react-router-dom";

const Actions = () => {
  const navigate = useNavigate();

  const handleAction = (label) => {
    alert(`🚀 Coming Soon!\n${label} is under development. Stay tuned!`);
  };

  return (
    <div className="quick-actions-mobile-row">
      <div className="action-mobile-btn" onClick={() => navigate("/insights")}>
        <div className="action-mobile-icon-wrap ai-gradient">
          <MdAutoAwesome size={26} color="#FFFFFF" />
        </div>
        <div className="action-mobile-label">AI Insights</div>
      </div>
      <div className="action-mobile-btn" onClick={() => navigate("/budget")}>
        <div className="action-mobile-icon-wrap budget-gradient">
          <MdPieChart size={26} color="#FFFFFF" />
        </div>
        <div className="action-mobile-label">Budget</div>
      </div>
      <div className="action-mobile-btn" onClick={() => navigate("/reports")}>
        <div className="action-mobile-icon-wrap reports-gradient">
          <MdListAlt size={26} color="#FFFFFF" />
        </div>
        <div className="action-mobile-label">Reports</div>
      </div>
      <div className="action-mobile-btn" onClick={() => navigate("/analytics")}>
        <div className="action-mobile-icon-wrap analytics-gradient">
          <MdAnalytics size={26} color="#FFFFFF" />
        </div>
        <div className="action-mobile-label">Analytics</div>
      </div>
    </div>
  );
};

export default Actions;
