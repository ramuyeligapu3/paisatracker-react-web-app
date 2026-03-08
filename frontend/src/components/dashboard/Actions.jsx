// frontend/src/components/dashboard/Actions.jsx
import React from "react";
import { MdAutoAwesome, MdPieChart, MdTrackChanges, MdMoreHoriz } from "react-icons/md";
import { useNavigate } from "react-router-dom";

const Actions = () => {
  const navigate = useNavigate();

  const handleAction = (label) => {
    alert(`🚀 Coming Soon!\n${label} is under development. Stay tuned!`);
  };

  return (
    <div className="quick-actions-mobile-row">
      <div className="action-mobile-btn" onClick={() => handleAction("AI Insights")}>
        <div className="action-mobile-icon-wrap">
          <MdAutoAwesome size={24} color="#1E232C" />
        </div>
        <div className="action-mobile-label">AI Insights</div>
      </div>
      <div className="action-mobile-btn" onClick={() => navigate("/budget")}>
        <div className="action-mobile-icon-wrap">
          <MdPieChart size={24} color="#1E232C" />
        </div>
        <div className="action-mobile-label">Budget</div>
      </div>
      <div className="action-mobile-btn" onClick={() => handleAction("Goals")}>
        <div className="action-mobile-icon-wrap">
          <MdTrackChanges size={24} color="#1E232C" />
        </div>
        <div className="action-mobile-label">Goals</div>
      </div>
      <div className="action-mobile-btn" onClick={() => handleAction("More")}>
        <div className="action-mobile-icon-wrap">
          <MdMoreHoriz size={24} color="#1E232C" />
        </div>
        <div className="action-mobile-label">More</div>
      </div>
    </div>
  );
};

export default Actions;
