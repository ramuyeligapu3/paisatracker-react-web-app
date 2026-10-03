// frontend/src/pages/PricingPlansPage.jsx
import React, { useEffect, useState } from 'react';
import { MdCardMembership, MdCheckCircle, MdPayment, MdStar } from 'react-icons/md';
import api from '../apis/api';
import Toast from '../components/Toast';
import './PricingPlansPage.css';

const PricingPlansPage = () => {
    const [plans, setPlans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
    const [selectedPlan, setSelectedPlan] = useState(null);
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [purchasing, setPurchasing] = useState(false);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type }), 3000);
    };

    useEffect(() => {
        const fetchPlans = async () => {
            try {
                const res = await api.get('/auth/public-plans');
                if (res.data.success && Array.isArray(res.data.data)) {
                    setPlans(res.data.data);
                }
            } catch (err) {
                console.error('Failed to load plans:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchPlans();

        // Check if returning from payment redirect
        const urlParams = new URLSearchParams(window.location.search);
        const status = urlParams.get('status');
        const paymentId = urlParams.get('payment_id');

        if (status) {
            if (status === 'success') {
                showToast(`Payment Successful! Payment ID: ${paymentId || ''}`, 'success');
            } else {
                showToast('Payment was not completed or failed.', 'error');
            }
            // Clean URL query string
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }, []);

    const handleSelectPlan = (plan) => {
        if (plan.price === 0) {
            showToast('You are currently on the Free Tier!');
            return;
        }
        setSelectedPlan(plan);
        setShowCheckoutModal(true);
    };

    const [selectedGateway, setSelectedGateway] = useState('payu');

    const handleConfirmPurchase = async () => {
        setPurchasing(true);
        try {
            const res = await api.post('/api/payments/buy-plan', {
                plan_id: selectedPlan.plan_id,
                gateway: selectedGateway,
                return_url: `${window.location.origin}/plans?payment=status`
            });

            const data = res.data;
            if (data.redirect_url) {
                // If form_params returned (PayU Hosted Checkout form)
                if (data.raw_reference?.form_params) {
                    const form = document.createElement('form');
                    form.method = 'POST';
                    form.action = data.redirect_url;
                    Object.entries(data.raw_reference.form_params).forEach(([key, val]) => {
                        const input = document.createElement('input');
                        input.type = 'hidden';
                        input.name = key;
                        input.value = val;
                        form.appendChild(input);
                    });
                    document.body.appendChild(form);
                    form.submit();
                    return;
                }
                window.location.href = data.redirect_url;
            } else if (data.deeplink) {
                window.location.href = data.deeplink;
            } else {
                showToast(`Payment initiated! Reference ID: ${data.payment_id}`, 'success');
                setShowCheckoutModal(false);
            }
        } catch (err) {
            console.error('Payment Error:', err);
            showToast(err.response?.data?.detail || 'Failed to initiate payment', 'error');
        } finally {
            setPurchasing(false);
        }
    };

    if (loading) {
        return (
            <div className="plans-loading-wrapper">
                <div className="admin-spinner" />
                <p>Loading membership plans...</p>
            </div>
        );
    }

    return (
        <div className="pricing-page-pane fade-in">
            <div className="pricing-header">
                <div className="badge-pill">
                    <MdStar color="var(--primary-color)" /> Membership Plans
                </div>
                <h1>Choose the Right Plan for You</h1>
                <p>Unlock advanced AI financial tools, automated reports, and unlimited expense tracking.</p>
            </div>

            <div className="plans-cards-grid">
                {plans.length === 0 ? (
                    <div className="empty-plans-box">
                        <MdCardMembership size={48} color="var(--text-muted)" />
                        <h3>No Active Plans Available</h3>
                        <p>Please check back later or contact support.</p>
                    </div>
                ) : (
                    plans.map((plan) => {
                        const isPopular = plan.plan_id === 'pro';
                        return (
                            <div className={`user-plan-card ${isPopular ? 'popular' : ''}`} key={plan.plan_id}>
                                {isPopular && <span className="popular-tag">MOST POPULAR</span>}
                                <div className="plan-title-box">
                                    <h3>{plan.name}</h3>
                                    <span className="billing-badge">{plan.billing_cycle}</span>
                                </div>

                                <div className="plan-price-box">
                                    <span className="currency-symbol">₹</span>
                                    <span className="price-amount">{plan.price.toLocaleString()}</span>
                                    <span className="price-cycle">/{plan.billing_cycle === 'lifetime' ? 'once' : 'month'}</span>
                                </div>

                                <div className="features-list">
                                    {plan.features && plan.features.length > 0 ? (
                                        plan.features.map((feat, idx) => (
                                            <div className="feature-item" key={idx}>
                                                <MdCheckCircle color="var(--primary-color)" size={18} />
                                                <span>{feat}</span>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="feature-item muted">
                                            <MdCheckCircle color="#aaa" size={18} />
                                            <span>Standard PaisaTracker Features</span>
                                        </div>
                                    )}
                                </div>

                                <button 
                                    className={`buy-plan-btn ${isPopular ? 'primary' : 'secondary'}`}
                                    onClick={() => handleSelectPlan(plan)}
                                >
                                    {plan.price === 0 ? 'Current Plan' : `Upgrade to ${plan.name}`}
                                </button>
                            </div>
                        );
                    })
                )}
            </div>

            <Toast show={toast.show} message={toast.message} type={toast.type} />

            {/* Checkout Confirmation Modal */}
            {showCheckoutModal && selectedPlan && (
                <div className="admin-modal-overlay" onClick={() => setShowCheckoutModal(false)}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdPayment size={24} color="var(--primary-color)" />
                                Complete Subscription Purchase
                            </h2>
                            <button className="close-modal-btn" onClick={() => setShowCheckoutModal(false)}>&times;</button>
                        </div>
                        <div className="checkout-modal-body" style={{ padding: '1rem 0' }}>
                            <div className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', fontWeight: 600 }}>
                                <span>Selected Tier:</span>
                                <span>{selectedPlan.name}</span>
                            </div>
                            <div className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', fontWeight: 600 }}>
                                <span>Billing Cycle:</span>
                                <span style={{ textTransform: 'capitalize' }}>{selectedPlan.billing_cycle}</span>
                            </div>
                            <div className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem', fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary-color)' }}>
                                <span>Total Price:</span>
                                <span>₹{selectedPlan.price.toLocaleString()}</span>
                            </div>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-main)' }}>
                                    Select Payment Gateway Provider:
                                </label>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                                    {/* PayU Option Card */}
                                    <div
                                        onClick={() => setSelectedGateway('payu')}
                                        style={{
                                            border: selectedGateway === 'payu' ? '2px solid #10b981' : '1px solid rgba(255,255,255,0.12)',
                                            background: selectedGateway === 'payu' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255,255,255,0.03)',
                                            borderRadius: '12px',
                                            padding: '0.85rem 1rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justify: 'space-between',
                                            boxShadow: selectedGateway === 'payu' ? '0 4px 14px rgba(16,185,129,0.2)' : 'none'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <div style={{
                                                    background: '#10b981',
                                                    color: '#ffffff',
                                                    fontWeight: 800,
                                                    fontSize: '0.75rem',
                                                    padding: '2px 8px',
                                                    borderRadius: '6px',
                                                    letterSpacing: '0.5px'
                                                }}>
                                                    PayU
                                                </div>
                                                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>PayU</span>
                                            </div>
                                            <input
                                                type="radio"
                                                name="gateway"
                                                value="payu"
                                                checked={selectedGateway === 'payu'}
                                                onChange={() => setSelectedGateway('payu')}
                                                style={{ accentColor: '#10b981' }}
                                            />
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            UPI, Cards, NetBanking, QR Code
                                        </div>
                                    </div>

                                    {/* Razorpay Option Card */}
                                    <div
                                        onClick={() => setSelectedGateway('razorpay')}
                                        style={{
                                            border: selectedGateway === 'razorpay' ? '2px solid #3b82f6' : '1px solid rgba(255,255,255,0.12)',
                                            background: selectedGateway === 'razorpay' ? 'rgba(59, 130, 246, 0.08)' : 'rgba(255,255,255,0.03)',
                                            borderRadius: '12px',
                                            padding: '0.85rem 1rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justify: 'space-between',
                                            boxShadow: selectedGateway === 'razorpay' ? '0 4px 14px rgba(59,130,246,0.2)' : 'none'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <div style={{
                                                    background: '#3b82f6',
                                                    color: '#ffffff',
                                                    fontWeight: 800,
                                                    fontSize: '0.75rem',
                                                    padding: '2px 8px',
                                                    borderRadius: '6px',
                                                    letterSpacing: '0.5px'
                                                }}>
                                                    RZP
                                                </div>
                                                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Razorpay</span>
                                            </div>
                                            <input
                                                type="radio"
                                                name="gateway"
                                                value="razorpay"
                                                checked={selectedGateway === 'razorpay'}
                                                onChange={() => setSelectedGateway('razorpay')}
                                                style={{ accentColor: '#3b82f6' }}
                                            />
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            UPI Intent, Cards, Wallets
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                                Payment will be processed securely via your configured payment gateway.
                            </p>

                            <div className="admin-modal-actions">
                                <button className="admin-sec-btn" onClick={() => setShowCheckoutModal(false)}>Cancel</button>
                                <button className="admin-primary-btn" onClick={handleConfirmPurchase} disabled={purchasing}>
                                    {purchasing ? 'Processing...' : `Pay ₹${selectedPlan.price.toLocaleString()}`}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PricingPlansPage;
