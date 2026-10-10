// frontend/src/pages/PricingPlansPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdCardMembership, MdCheckCircle, MdPayment, MdStar, MdError, MdContentCopy, MdRefresh } from 'react-icons/md';
import api from '../apis/api';
import Toast from '../components/Toast';
import Loader from '../components/Loader/Loader';
import './PricingPlansPage.css';


const PricingPlansPage = () => {
    const navigate = useNavigate();
    const [plans, setPlans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
    const [selectedPlan, setSelectedPlan] = useState(null);
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [purchasing, setPurchasing] = useState(false);

    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [showFailureModal, setShowFailureModal] = useState(false);
    const [paymentRefId, setPaymentRefId] = useState('');
    const [userPlanId, setUserPlanId] = useState('free');
    const [copied, setCopied] = useState(false);
    const [history, setHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type }), 3000);
    };

    useEffect(() => {
        const fetchPlans = async () => {
            try {
                const res = await api.get('/auth/public-plans', { skipGlobalLoader: true });
                if (res.data.success && Array.isArray(res.data.data)) {
                    setPlans(res.data.data);
                }
            } catch (err) {
                console.error('Failed to load plans:', err);
            } finally {
                setLoading(false);
            }
        };
        const fetchUserMe = async () => {
            try {
                const res = await api.get('/auth/me', { skipGlobalLoader: true });
                if (res.data.success && res.data.data?.plan_id) {
                    setUserPlanId(res.data.data.plan_id);
                }
            } catch (e) { }
        };
        const fetchHistory = async () => {
            setHistoryLoading(true);
            try {
                const res = await api.get('/api/payments/history', { skipGlobalLoader: true });
                if (res.data.success && Array.isArray(res.data.data)) {
                    setHistory(res.data.data);
                }
            } catch (e) {
                console.error('Failed to load payment history:', e);
            } finally {
                setHistoryLoading(false);
            }
        };

        fetchPlans();
        fetchUserMe();
        fetchHistory();

        // Check if returning from payment redirect
        const urlParams = new URLSearchParams(window.location.search);
        const status = urlParams.get('status');
        const paymentId = urlParams.get('payment_id');

        if (status) {
            setPaymentRefId(paymentId || 'pay_ref_' + Math.random().toString(36).substring(2, 9));
            if (status === 'success') {
                setShowSuccessModal(true);
            } else {
                setShowFailureModal(true);
            }
            // Clean URL query string
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }, []);

    const handleSelectPlan = (plan) => {
        if (plan.plan_id === userPlanId || (plan.price === 0 && userPlanId === 'free')) {
            showToast('You are currently on this Plan!');
            return;
        }
        navigate('/checkout', { state: { plan } });
    };

    const [selectedGateway, setSelectedGateway] = useState('payu');

    const handleConfirmPurchase = async () => {
        setPurchasing(true);
        try {
            const res = await api.post('/api/payments/buy-plan', {
                plan_id: selectedPlan.plan_id,
                gateway: selectedGateway,
                return_url: `${window.location.origin}/plans?payment=status`
            }, { 
                skipGlobalLoader: true,
                headers: { 'Idempotency-Key': `idem_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` }
            });

            const data = res.data;
            const isRazorpay = selectedGateway === 'razorpay' || selectedGateway === 'razor_pay';
            
            if (isRazorpay) {
                if (!window.Razorpay) {
                    const script = document.createElement('script');
                    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
                    await new Promise((resolve) => {
                        script.onload = resolve;
                        script.onerror = resolve;
                        document.body.appendChild(script);
                    });
                }
                if (window.Razorpay) {
                    const rzpOrderId = data.raw_reference?.rzp_order_id || data.provider_payment_id;
                    const rzpKey = data.raw_reference?.key_id || 'rzp_test_Tl51DrSokyN35Z';
                    
                    const options = {
                        key: rzpKey,
                        amount: Math.round(Number(selectedPlan.price) * 100),
                        currency: 'INR',
                        name: 'PaisaTracker',
                        description: `Subscription: ${selectedPlan.name}`,
                        order_id: (rzpOrderId && rzpOrderId.startsWith('order_')) ? rzpOrderId : undefined,
                        theme: { color: '#2abb8c' },
                        handler: async function (response) {
                            try {
                                await api.post(`/api/payments/${data.payment_id}/verify`, {
                                    provider_payment_id: response.razorpay_payment_id,
                                    raw_data: response
                                });
                                showToast('Payment verified successfully! 🎉', 'success');
                                window.location.href = '/plans?payment=success';
                            } catch (e) {
                                showToast('Payment status pending verification', 'info');
                                window.location.href = '/plans?payment=status';
                            }
                        }
                    };
                    const rzp = new window.Razorpay(options);
                    rzp.open();
                    setShowCheckoutModal(false);
                    return;
                }
            }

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
        return <Loader message="Loading membership plans..." fullScreen={false} />;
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
                        const isCurrent = plan.plan_id === userPlanId || (plan.price === 0 && userPlanId === 'free');
                        return (
                            <div className={`user-plan-card ${isCurrent ? 'current-active-plan' : isPopular ? 'popular' : ''}`} key={plan.plan_id}>
                                {isCurrent ? (
                                    <span className="popular-tag" style={{ background: '#10b981' }}>YOUR ACTIVE PLAN</span>
                                ) : isPopular ? (
                                    <span className="popular-tag">MOST POPULAR</span>
                                ) : null}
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
                                    className={`buy-plan-btn ${isCurrent ? 'secondary' : isPopular ? 'primary' : 'secondary'}`}
                                    onClick={() => handleSelectPlan(plan)}
                                    disabled={isCurrent}
                                    style={isCurrent ? { opacity: 0.7, cursor: 'default', background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', border: '1px solid #10b981' } : {}}
                                >
                                    {isCurrent ? 'Current Plan' : `Upgrade to ${plan.name}`}
                                </button>
                            </div>
                        );
                    })
                )}
            </div>

            {/* My Billing & Purchase History Section */}
            <div style={{ marginTop: '4rem', paddingTop: '2.5rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.25rem' }}>
                    <MdPayment size={24} color="var(--primary-color)" />
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                        My Billing & Purchase History
                    </h2>
                </div>

                {historyLoading ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                        Loading transaction history...
                    </div>
                ) : history.length === 0 ? (
                    <div style={{
                        background: 'rgba(255, 255, 255, 0.02)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        borderRadius: '16px',
                        padding: '2rem',
                        textAlign: 'center',
                        color: 'var(--text-muted)'
                    }}>
                        <p style={{ margin: 0, fontSize: '0.9rem' }}>No purchase transactions found yet.</p>
                    </div>
                ) : (
                    <div className="admin-table-container">
                        <table className="admin-custom-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Transaction Ref</th>
                                    <th>Amount</th>
                                    <th>Method</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((tx) => (
                                    <tr key={tx.payment_id}>
                                        <td style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                                            {new Date(tx.created_at).toLocaleString()}
                                        </td>
                                        <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary-color)', fontSize: '0.85rem' }}>
                                            {tx.payment_id}
                                        </td>
                                        <td style={{ fontWeight: 800 }}>
                                            ₹{tx.amount?.toLocaleString()} {tx.currency?.toUpperCase()}
                                        </td>
                                        <td style={{ textTransform: 'uppercase', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                            {tx.gateway} ({tx.payment_method})
                                        </td>
                                        <td>
                                            <span style={{
                                                padding: '4px 10px',
                                                borderRadius: '20px',
                                                fontSize: '0.75rem',
                                                fontWeight: 800,
                                                textTransform: 'uppercase',
                                                background: (tx.status || '').toLowerCase() === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                                                color: (tx.status || '').toLowerCase() === 'success' ? '#10b981' : '#eab308',
                                                border: `1px solid ${(tx.status || '').toLowerCase() === 'success' ? '#10b981' : '#eab308'}`
                                            }}>
                                                {tx.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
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
                                            justifyContent: 'space-between',
                                            boxShadow: selectedGateway === 'payu' ? '0 4px 14px rgba(16,185,129,0.2)' : 'none'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                                <svg width="48" height="28" viewBox="0 0 54 36" fill="none">
                                                    <rect width="54" height="36" rx="8" fill="#002B49" />
                                                    <text x="7" y="24" fill="#FFFFFF" fontSize="15" fontWeight="900" fontFamily="sans-serif" letterSpacing="-0.5">Pay</text>
                                                    <text x="36" y="24" fill="#8CB82B" fontSize="16" fontWeight="900" fontFamily="sans-serif">U</text>
                                                </svg>
                                                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>PayU Hosted</span>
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
                                            justifyContent: 'space-between',
                                            boxShadow: selectedGateway === 'razorpay' ? '0 4px 14px rgba(59,130,246,0.2)' : 'none'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                                <svg width="72" height="28" viewBox="0 0 80 36" fill="none">
                                                    <rect width="80" height="36" rx="8" fill="#02042B" />
                                                    <g transform="translate(5, 9)">
                                                        <polygon points="2,16 10,2 16,2 8,16" fill="#0B72E7" />
                                                        <polygon points="7,16 15,2 20,2 12,16" fill="#52B6FF" />
                                                        <text x="22" y="13" fill="#FFFFFF" fontSize="10" fontWeight="900" fontFamily="sans-serif" letterSpacing="-0.2">Razorpay</text>
                                                    </g>
                                                </svg>
                                                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Razorpay Express</span>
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

            {/* Premium Glassmorphic Payment Success Modal */}
            {showSuccessModal && (
                <div className="admin-modal-overlay fade-in" style={{ backdropFilter: 'blur(16px)', background: 'rgba(7, 10, 19, 0.82)' }}>
                    <div className="admin-modal-content success-modal-card" style={{
                        maxWidth: '440px',
                        textAlign: 'center',
                        padding: '2.5rem 2rem',
                        borderRadius: '28px',
                        background: 'linear-gradient(165deg, rgba(16, 24, 39, 0.95), rgba(10, 15, 26, 0.98))',
                        border: '1px solid rgba(42, 187, 140, 0.25)',
                        boxShadow: '0 25px 60px -15px rgba(42, 187, 140, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
                    }}>
                        {/* Animated Icon Badge */}
                        <div style={{
                            width: '76px',
                            height: '76px',
                            margin: '0 auto 1.5rem',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 12px 30px rgba(16, 185, 129, 0.45)',
                            position: 'relative'
                        }}>
                            <MdCheckCircle size={44} />
                        </div>

                        <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '0.35rem 1rem',
                            borderRadius: '50px',
                            background: 'rgba(16, 185, 129, 0.12)',
                            color: '#34d399',
                            border: '1px solid rgba(52, 211, 153, 0.3)',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            letterSpacing: '0.6px',
                            marginBottom: '1rem'
                        }}>
                            PAYMENT SUCCESSFUL
                        </div>

                        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.6rem', color: '#ffffff', letterSpacing: '-0.5px' }}>
                            Subscription Activated! 🎉
                        </h2>

                        <p style={{ fontSize: '0.9rem', color: 'rgba(255, 255, 255, 0.65)', marginBottom: '1.75rem', lineHeight: '1.55' }}>
                            Welcome aboard! Your membership has been updated and all premium features are now unlocked.
                        </p>

                        {/* Transaction Ref Box */}
                        {paymentRefId && (
                            <div style={{
                                background: 'rgba(255, 255, 255, 0.03)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                borderRadius: '16px',
                                padding: '0.85rem 1.1rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '1.75rem'
                            }}>
                                <div style={{ textAlign: 'left' }}>
                                    <div style={{ fontSize: '0.68rem', color: 'rgba(255, 255, 255, 0.45)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.5px' }}>Transaction Ref</div>
                                    <div style={{ fontSize: '0.875rem', fontFamily: 'Fira Code, Consolas, monospace', color: '#34d399', fontWeight: 700, marginTop: '2px' }}>{paymentRefId}</div>
                                </div>
                                <button
                                    onClick={() => {
                                        navigator.clipboard.writeText(paymentRefId);
                                        setCopied(true);
                                        setTimeout(() => setCopied(false), 2000);
                                    }}
                                    style={{
                                        background: 'rgba(255, 255, 255, 0.06)',
                                        border: '1px solid rgba(255, 255, 255, 0.1)',
                                        borderRadius: '8px',
                                        color: copied ? '#34d399' : '#e2e8f0',
                                        cursor: 'pointer',
                                        fontSize: '0.78rem',
                                        padding: '0.4rem 0.75rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        fontWeight: 600,
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    <MdContentCopy size={15} />
                                    <span>{copied ? 'Copied!' : 'Copy'}</span>
                                </button>
                            </div>
                        )}

                        <button
                            className="buy-plan-btn primary"
                            style={{
                                width: '100%',
                                padding: '0.95rem',
                                fontSize: '1rem',
                                fontWeight: 800,
                                borderRadius: '16px',
                                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                border: 'none',
                                color: '#ffffff',
                                boxShadow: '0 10px 25px rgba(16, 185, 129, 0.4)',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                            }}
                            onClick={() => {
                                setShowSuccessModal(false);
                                navigate('/');
                            }}
                        >
                            Go to Dashboard →
                        </button>
                    </div>
                </div>
            )}

            {/* Production Grade Payment Failure Modal */}
            {showFailureModal && (
                <div className="admin-modal-overlay fade-in" style={{ backdropFilter: 'blur(10px)', background: 'rgba(0, 0, 0, 0.75)' }}>
                    <div className="admin-modal-content failure-modal-card" style={{
                        maxWidth: '460px',
                        textAlign: 'center',
                        padding: '2.5rem 2rem',
                        borderRadius: '24px',
                        background: 'linear-gradient(145deg, rgba(20, 24, 33, 0.95), rgba(15, 23, 42, 0.98))',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        boxShadow: '0 20px 50px rgba(239, 68, 68, 0.15)'
                    }}>
                        {/* Warning Glow Icon */}
                        <div style={{ position: 'relative', width: '80px', height: '80px', margin: '0 auto 1.5rem' }}>
                            <div style={{
                                width: '80px',
                                height: '80px',
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 10px 25px rgba(239, 68, 68, 0.4)',
                                position: 'relative',
                                zIndex: 2
                            }}>
                                <MdError size={48} />
                            </div>
                        </div>

                        <div className="badge-pill" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', display: 'inline-flex', marginBottom: '0.75rem' }}>
                            PAYMENT NOT COMPLETED
                        </div>

                        <h2 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '0.5rem', color: '#ffffff', letterSpacing: '-0.5px' }}>
                            Payment Unsuccessful
                        </h2>

                        <p style={{ fontSize: '0.95rem', color: 'rgba(255, 255, 255, 0.7)', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                            The transaction was cancelled or could not be verified. No charges were deducted from your account.
                        </p>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                            <button
                                className="admin-sec-btn"
                                style={{
                                    padding: '0.85rem',
                                    borderRadius: '12px',
                                    fontWeight: 700,
                                    fontSize: '0.9rem'
                                }}
                                onClick={() => setShowFailureModal(false)}
                            >
                                Dismiss
                            </button>

                            <button
                                className="buy-plan-btn primary"
                                style={{
                                    padding: '0.85rem',
                                    borderRadius: '12px',
                                    fontWeight: 800,
                                    fontSize: '0.9rem',
                                    background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                                    boxShadow: '0 6px 16px rgba(239, 68, 68, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px'
                                }}
                                onClick={() => {
                                    setShowFailureModal(false);
                                    if (plans.length > 0) {
                                        setSelectedPlan(plans.find(p => p.plan_id === 'pro') || plans[0]);
                                        setShowCheckoutModal(true);
                                    }
                                }}
                            >
                                <MdRefresh size={18} />
                                Try Again
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PricingPlansPage;
