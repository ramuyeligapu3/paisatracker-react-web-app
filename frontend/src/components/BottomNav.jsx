// frontend/src/components/BottomNav.jsx
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MdHome, MdOutlineInsertChartOutlined, MdAddCircle, MdOutlineAccountBalanceWallet, MdHistory } from 'react-icons/md';
import './BottomNav.css';

const BottomNav = () => {
    const location = useLocation();
    const navigate = useNavigate();

    const handleNav = (path, options = {}) => {
        navigate(path, options);
    };

    return (
        <div className="bottom-nav">
            <div
                className={`bottom-nav-item ${location.pathname === '/' ? 'active' : ''}`}
                onClick={() => handleNav('/')}
            >
                <MdHome size={28} />
                <span>Home</span>
            </div>

            <div
                className={`bottom-nav-item ${location.pathname === '/stats' ? 'active' : ''}`}
                onClick={() => handleNav('/stats')}
            >
                <MdOutlineInsertChartOutlined size={28} />
                <span>Stats</span>
            </div>

            <div className="bottom-nav-item fab-container" onClick={() => handleNav('/transactions', { state: { openAddModal: true } })}>
                <div className="fab-button">
                    <MdAddCircle size={48} color="var(--primary-color)" />
                </div>
            </div>

            <div
                className={`bottom-nav-item ${location.pathname === '/wallet' ? 'active' : ''}`}
                onClick={() => alert("Wallet - Coming Soon")}
            >
                <MdOutlineAccountBalanceWallet size={28} />
                <span>Wallet</span>
            </div>

            <div
                className={`bottom-nav-item ${location.pathname === '/transactions' ? 'active' : ''}`}
                onClick={() => handleNav('/transactions')}
            >
                <MdHistory size={28} />
                <span>History</span>
            </div>
        </div>
    );
};

export default BottomNav;
