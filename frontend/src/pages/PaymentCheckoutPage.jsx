import React, { useState, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  MdShield,
  MdLock,
  MdCheckCircle,
  MdLocalOffer,
  MdArrowBack,
  MdArrowForward,
  MdErrorOutline,
  MdVerifiedUser,
  MdLaunch,
  MdPerson,
  MdPayment,
  MdReceiptLong
} from 'react-icons/md';
import api from '../apis/api';
import { useAuth } from '../context/AuthContext';
import './PaymentCheckoutPage.css';

export default function PaymentCheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  // Selected plan from router state or default fallback
  const plan = location.state?.plan || {
    plan_id: 'pro_monthly',
    name: 'Pro Premium Plan',
    billing_cycle: 'Monthly',
    price: 499
  };

  // Stepper state: Step 1 (Billing) -> Step 2 (Gateway Selection) -> Step 3 (Review & Pay)
  const [currentStep, setCurrentStep] = useState(1);

  // Form State
  const [selectedGateway, setSelectedGateway] = useState('payu'); // 'payu' | 'razorpay'
  const [billingDetails, setBillingDetails] = useState({
    name: user?.name || user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    gstin: ''
  });

  // Coupon state
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState('');

  // UI state
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const subtotal = plan.price || 499;

  const discount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.type === 'percentage') return (subtotal * appliedCoupon.value) / 100;
    return appliedCoupon.value;
  }, [subtotal, appliedCoupon]);

  const tax = useMemo(() => Math.round((subtotal - discount) * 0.18), [subtotal, discount]); // 18% GST
  const totalAmount = useMemo(() => Math.max(0, subtotal - discount + tax), [subtotal, discount, tax]);

  // Coupon apply handler
  const handleApplyCoupon = () => {
    setCouponError('');
    const codeUpper = couponCode.trim().toUpperCase();
    if (!codeUpper) return;

    if (codeUpper === 'PAISA20' || codeUpper === 'SAVE20') {
      setAppliedCoupon({ code: codeUpper, type: 'percentage', value: 20, label: '20% OFF' });
    } else if (codeUpper === 'FLAT100') {
      setAppliedCoupon({ code: codeUpper, type: 'flat', value: 100, label: '₹100 OFF' });
    } else {
      setCouponError('Invalid coupon code. Try PAISA20 or FLAT100.');
    }
  };

  // Step 1 Validation
  const handleNextToGateway = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!billingDetails.name.trim() || !billingDetails.email.trim()) {
      setErrorMsg('Please enter your name and email address to proceed.');
      return;
    }
    setCurrentStep(2);
  };

  // Step 2 Validation
  const handleNextToReview = (e) => {
    e.preventDefault();
    setErrorMsg('');
    setCurrentStep(3);
  };

  // Final Pay Action
  const handlePayNow = async () => {
    if (isProcessing) return; // Guard against double clicks / multiple hits
    setErrorMsg('');
    setIsProcessing(true);

    try {
      const res = await api.post('/api/payments/buy-plan', {
        plan_id: plan.plan_id || 'pro_monthly',
        gateway: selectedGateway,
        coupon_code: appliedCoupon?.code,
        return_url: `${window.location.origin}/plans?payment=status`
      }, { 
        skipGlobalLoader: true,
        headers: { 'Idempotency-Key': `idem_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` }
      });


      const data = res.data;

const loadRazorpaySDK = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

      // Handle Razorpay Modal Checkout if gateway is razorpay / razor_pay
      const isRazorpay = selectedGateway === 'razorpay' || selectedGateway === 'razor_pay' || selectedGateway.includes('razor');
      if (isRazorpay) {
        const loaded = await loadRazorpaySDK();
        if (!loaded || !window.Razorpay) {
          throw new Error('Razorpay SDK failed to load. Please check your network connection.');
        }

        const rzpOrderId = data.raw_reference?.rzp_order_id || data.provider_payment_id || data.payment_id;
        const rzpKey = data.raw_reference?.key_id || 'rzp_test_Tl51DrSokyN35Z';
        
        const options = {
          key: rzpKey,
          amount: totalAmount * 100,
          currency: 'INR',
          name: 'PaisaTracker',
          description: `Subscription: ${plan.name}`,
          order_id: (rzpOrderId && rzpOrderId.startsWith('order_')) ? rzpOrderId : undefined,
          prefill: {
            name: billingDetails.name,
            email: billingDetails.email,
            contact: billingDetails.phone
          },
          theme: { color: '#2abb8c' },
          handler: async function (response) {
            try {
              const verifyRes = await api.post(`/api/payments/${data.payment_id}/verify`, {
                provider_payment_id: response.razorpay_payment_id,
                raw_data: response
              });
              const statusVal = verifyRes.data?.data?.status || verifyRes.data?.status;
              if (statusVal === 'failed') {
                setErrorMsg('Payment failed or was declined by your bank.');
                setIsProcessing(false);
              } else {
                navigate(`/plans?payment=success&payment_id=${data.payment_id}`);
              }
            } catch (err) {
              console.error('Razorpay verification error:', err);
              setErrorMsg(err.response?.data?.detail || 'Payment verification failed. Please try again.');
              setIsProcessing(false);
            }
          },
          modal: {
            ondismiss: function () {
              setIsProcessing(false);
            }
          }
        };
        const rzp = new window.Razorpay(options);
        rzp.open();
        return;
      }

      if (data.redirect_url) {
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
      } else if (data.payment_id) {
        navigate(`/plans?payment=success&payment_id=${data.payment_id}`);
      } else {
        throw new Error('Payment gateway response did not contain redirect URL.');
      }
    } catch (err) {
      console.error('Payment Initialization Error:', err);
      setErrorMsg(err.response?.data?.detail || err.message || 'Payment initiation failed. Please try again.');
      setIsProcessing(false); // Unlock button only on failure so user can retry
    }
  };

  return (
    <div className="checkout-page-container fade-in">
      {/* Top Header Nav */}
      <header className="checkout-header">
        <button className="back-btn" onClick={() => navigate('/plans')}>
          <MdArrowBack size={18} /> Back to Plans
        </button>
        <div className="brand-logo">
          <MdShield size={24} color="var(--primary-color, #2abb8c)" />
          <span>PaisaTracker Checkout</span>
        </div>
        <div className="secure-badge">
          <MdLock color="var(--primary-color, #2abb8c)" size={16} /> 256-Bit SSL Encrypted
        </div>
      </header>

      {/* Stepper Header */}
      <div className="stepper-bar">
        <div
          className={`step-item ${currentStep >= 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`}
          onClick={() => currentStep > 1 && setCurrentStep(1)}
        >
          <div className="step-number">{currentStep > 1 ? <MdCheckCircle size={18} /> : '1'}</div>
          <div className="step-label">Billing Info</div>
        </div>
        <div className="step-line" />
        <div
          className={`step-item ${currentStep >= 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`}
          onClick={() => currentStep > 2 && setCurrentStep(2)}
        >
          <div className="step-number">{currentStep > 2 ? <MdCheckCircle size={18} /> : '2'}</div>
          <div className="step-label">Payment Gateway</div>
        </div>
        <div className="step-line" />
        <div className={`step-item ${currentStep === 3 ? 'active' : ''}`}>
          <div className="step-number">3</div>
          <div className="step-label">Review & Pay</div>
        </div>
      </div>

      {errorMsg && (
        <div className="checkout-error-banner">
          <MdErrorOutline size={22} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: BILLING INFORMATION */}
      {currentStep === 1 && (
        <div className="step-card-pane fade-in">
          <div className="step-pane-header">
            <MdPerson size={28} color="var(--primary-color, #2abb8c)" />
            <div>
              <h2>Step 1: Your Billing Details</h2>
              <p>Enter your contact information for invoice generation and account subscription.</p>
            </div>
          </div>

          <form onSubmit={handleNextToGateway}>
            <div className="input-group-grid">
              <div className="input-field">
                <label>Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={billingDetails.name}
                  onChange={(e) => setBillingDetails({ ...billingDetails, name: e.target.value })}
                />
              </div>
              <div className="input-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. john@example.com"
                  value={billingDetails.email}
                  onChange={(e) => setBillingDetails({ ...billingDetails, email: e.target.value })}
                />
              </div>
              <div className="input-field">
                <label>Mobile Number (Optional)</label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={billingDetails.phone}
                  onChange={(e) => setBillingDetails({ ...billingDetails, phone: e.target.value })}
                />
              </div>
              <div className="input-field">
                <label>GSTIN (Optional for Business Invoice)</label>
                <input
                  type="text"
                  placeholder="22AAAAA0000A1Z5"
                  value={billingDetails.gstin}
                  onChange={(e) => setBillingDetails({ ...billingDetails, gstin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>

            <div className="step-actions">
              <button type="button" className="sec-btn" onClick={() => navigate('/plans')}>
                Cancel
              </button>
              <button type="submit" className="primary-btn">
                Continue to Payment Gateway <MdArrowForward size={18} />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STEP 2: CHOOSE PAYMENT GATEWAY */}
      {currentStep === 2 && (
        <div className="step-card-pane fade-in">
          <div className="step-pane-header">
            <MdPayment size={28} color="var(--primary-color, #2abb8c)" />
            <div>
              <h2>Step 2: Choose Payment Gateway</h2>
              <p>Select your preferred third-party gateway to pay via UPI, Credit/Debit Card, or NetBanking.</p>
            </div>
          </div>

          <form onSubmit={handleNextToReview}>
            <div className="gateway-selector-grid">
              <div
                className={`gateway-card ${selectedGateway === 'payu' ? 'active-payu' : ''}`}
                onClick={() => setSelectedGateway('payu')}
              >
                <div className="gateway-header">
                  <span className="gateway-badge payu-badge">PayU</span>
                  <input
                    type="radio"
                    name="gateway"
                    value="payu"
                    checked={selectedGateway === 'payu'}
                    onChange={() => setSelectedGateway('payu')}
                  />
                </div>
                <div className="gateway-title">PayU India</div>
                <div className="gateway-desc">Pay safely via UPI Apps, Credit/Debit Cards, NetBanking & QR</div>
              </div>

              <div
                className={`gateway-card ${selectedGateway === 'razorpay' ? 'active-razorpay' : ''}`}
                onClick={() => setSelectedGateway('razorpay')}
              >
                <div className="gateway-header">
                  <span className="gateway-badge razorpay-badge">Razorpay</span>
                  <input
                    type="radio"
                    name="gateway"
                    value="razorpay"
                    checked={selectedGateway === 'razorpay'}
                    onChange={() => setSelectedGateway('razorpay')}
                  />
                </div>
                <div className="gateway-title">Razorpay</div>
                <div className="gateway-desc">GPay, PhonePe, Paytm, All Cards, EMIs & Wallets</div>
              </div>
            </div>

            <div className="step-actions">
              <button type="button" className="sec-btn" onClick={() => setCurrentStep(1)}>
                <MdArrowBack size={18} /> Back to Billing
              </button>
              <button type="submit" className="primary-btn">
                Review Order Summary <MdArrowForward size={18} />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STEP 3: REVIEW ORDER & PROCEED TO PAY */}
      {currentStep === 3 && (
        <div className="step-card-pane fade-in">
          <div className="step-pane-header">
            <MdReceiptLong size={28} color="var(--primary-color, #2abb8c)" />
            <div>
              <h2>Step 3: Review & Complete Payment</h2>
              <p>Verify your subscription details and proceed to the secure payment portal.</p>
            </div>
          </div>

          <div className="review-grid">
            {/* Customer & Gateway Summary Box */}
            <div className="review-box">
              <div className="review-section-header">
                <h4>Billing Info</h4>
                <button type="button" className="edit-link" onClick={() => setCurrentStep(1)}>
                  Edit
                </button>
              </div>
              <div className="review-data-row">
                <span className="label">Name:</span>
                <span className="val">{billingDetails.name}</span>
              </div>
              <div className="review-data-row">
                <span className="label">Email:</span>
                <span className="val">{billingDetails.email}</span>
              </div>
              {billingDetails.phone && (
                <div className="review-data-row">
                  <span className="label">Phone:</span>
                  <span className="val">{billingDetails.phone}</span>
                </div>
              )}

              <div className="review-section-header" style={{ marginTop: '1.25rem' }}>
                <h4>Selected Gateway</h4>
                <button type="button" className="edit-link" onClick={() => setCurrentStep(2)}>
                  Edit
                </button>
              </div>
              <div className="gateway-chosen-badge">
                <span className={`gateway-badge ${selectedGateway === 'payu' ? 'payu-badge' : 'razorpay-badge'}`}>
                  {selectedGateway.toUpperCase()}
                </span>
                <span>{selectedGateway === 'payu' ? 'PayU Hosted Gateway' : 'Razorpay Gateway'}</span>
              </div>
            </div>

            {/* Plan Breakdown & Promo Box */}
            <div className="review-box summary-review-box">
              <div className="plan-badge-details">
                <div>
                  <div className="plan-title">{plan.name}</div>
                  <div className="plan-cycle">{plan.billing_cycle} Subscription</div>
                </div>
                <div className="plan-price-tag">
                  ₹{subtotal.toLocaleString('en-IN')}
                </div>
              </div>

              {/* Coupon input */}
              <div className="coupon-box">
                <label>
                  <MdLocalOffer color="var(--primary-color, #2abb8c)" size={16} /> Promo Code
                </label>
                <div className="coupon-input-wrapper">
                  <input
                    type="text"
                    placeholder="e.g. PAISA20"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                  />
                  <button type="button" onClick={handleApplyCoupon}>
                    Apply
                  </button>
                </div>
                {couponError && <p className="coupon-err">{couponError}</p>}
                {appliedCoupon && (
                  <p className="coupon-success">
                    <MdCheckCircle color="var(--primary-color, #2abb8c)" size={16} /> Applied {appliedCoupon.code} ({appliedCoupon.label})
                  </p>
                )}
              </div>

              {/* Final Breakdown */}
              <div className="price-breakdown">
                <div className="price-row">
                  <span className="price-label">Subtotal</span>
                  <span className="price-val">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {discount > 0 && (
                  <div className="price-row discount-row">
                    <span className="price-label">Discount ({appliedCoupon?.code})</span>
                    <span className="price-val">- ₹{discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="price-row">
                  <span className="price-label">GST Tax (18%)</span>
                  <span className="price-val">₹{tax.toLocaleString('en-IN')}</span>
                </div>
                <div className="divider" />
                <div className="price-row total-row">
                  <span className="total-label">Total Payable</span>
                  <span className="total-val">₹{totalAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="step-actions" style={{ marginTop: '1.5rem' }}>
            <button
              type="button"
              className="sec-btn"
              onClick={() => setCurrentStep(2)}
              disabled={isProcessing}
              style={isProcessing ? { opacity: 0.5, pointerEvents: 'none' } : {}}
            >
              <MdArrowBack size={18} /> Back
            </button>
            <button
              type="button"
              className="primary-btn pay-final-btn"
              onClick={handlePayNow}
              disabled={isProcessing}
              style={isProcessing ? { opacity: 0.7, pointerEvents: 'none', cursor: 'not-allowed' } : {}}
            >
              {isProcessing ? (
                <div className="button-spinner-flex">
                  <span className="spinner-loader" /> 🔒 Payment Locked & Processing...
                </div>
              ) : (
                <div className="button-text-flex">
                  <span>Proceed to Pay ₹{totalAmount.toLocaleString('en-IN')}</span>
                  <MdLaunch size={20} />
                </div>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Trust Badges Footer */}
      <div className="checkout-trust-row">
        <div className="trust-item">
          <MdVerifiedUser size={18} color="var(--primary-color, #2abb8c)" />
          <span>Instant Account Activation</span>
        </div>
        <div className="trust-item">
          <MdShield size={18} color="var(--primary-color, #2abb8c)" />
          <span>7-Day Money-Back Guarantee</span>
        </div>
        <div className="trust-item">
          <MdLock size={18} color="var(--text-muted, #8a8a8e)" />
          <span>PCI-DSS Compliant Encryption</span>
        </div>
      </div>
    </div>
  );
}
