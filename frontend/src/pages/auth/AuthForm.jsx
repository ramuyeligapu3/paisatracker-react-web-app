// frontend/src/pages/auth/AuthForm.jsx
import { MdOutlineEmail, MdOutlineLock, MdOutlinePerson, MdVisibility, MdVisibilityOff, MdAndroid, MdArrowForward, MdVerifiedUser, MdLockOutline, MdCheckCircle, MdSecurity, MdKey } from 'react-icons/md';
import { FaGithub } from 'react-icons/fa';
import React, { useState, useEffect } from 'react';
import './AuthForm.css';
import Toast from '../../components/Toast';
import { login, signup, forgotPassword, googleLogin as apiGoogleLogin, getApkUrl, verify2FALogin } from '../../apis/authApi';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GoogleLogin } from '@react-oauth/google';

const AuthForm = ({ view, onSwitchView }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [apkUrl, setApkUrl] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Two-Factor Authentication state
  const [twoFactorData, setTwoFactorData] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);


  const navigate = useNavigate();
  const { login: authLogin } = useAuth();

  useEffect(() => {
    setErrors({});
  }, [view]);

  useEffect(() => {
    const fetchApk = async () => {
      try {
        const res = await getApkUrl();
        if (res.success && res.apk_url) {
          setApkUrl(res.apk_url);
        }
      } catch (err) {
        console.error('Failed to fetch APK URL:', err);
      }
    };
    fetchApk();
  }, []);

  const togglePasswordVisibility = () => setShowPassword((prev) => !prev);

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type }), 3000);
  };

  const validateForm = () => {
    let newErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (view === 'signup') {
      if (!displayName || displayName.trim().length < 2) {
        newErrors.displayName = 'Please enter a valid full name';
      }
    }

    if (!email) {
      newErrors.email = 'Email address is required';
    } else if (!emailRegex.test(email)) {
      newErrors.email = 'Enter a valid email address';
    }

    if (view !== 'forgot') {
      if (!password) {
        newErrors.password = 'Password is required';
      } else if (password.length < 6) {
        newErrors.password = 'Password must be at least 6 characters';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleGoogleSuccess = async (response) => {
    try {
      const res = await apiGoogleLogin(response.credential);
      if (res.success) {
        if (res.data?.twoFactorRequired) {
          setTwoFactorData(res.data);
          showToast('Google verified. Please enter your 2FA code.', 'info');
          return;
        }
        showToast(res.message, 'success');
        setTimeout(() => {
          authLogin(res.data.userId, res.data.accessToken, res.data.role);
          navigate(res.data.role === 'super_admin' ? '/admin' : '/');
        }, 1200);
      }
    } catch (err) {
      const message = err.response?.data?.message || 'Google Login failed';
      showToast(message, 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsSubmitting(true);

    try {
      let res;
      if (view === 'login') {
        res = await login(email, password);
        if (res.success) {
          if (res.data?.twoFactorRequired) {
            setTwoFactorData(res.data);
            showToast('Enter code from your Authenticator app', 'info');
            return;
          }
          showToast(res.message, 'success');
          setTimeout(() => {
            authLogin(res.data.userId, res.data.accessToken, res.data.role);
            navigate(res.data.role === 'super_admin' ? '/admin' : '/');
          }, 1200);
        }
      } else if (view === 'signup') {
        res = await signup(email, password, displayName);
        showToast(res.message, 'success');
        if (res.success) {
          onSwitchView('login');
        }
      } else if (view === 'forgot') {
        res = await forgotPassword(email);
        showToast(res.message || 'Check your email for a reset link.', 'success');
      }
    } catch (err) {
      const message = err.response?.data?.message || 'Something went wrong';
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTwoFactorSubmit = async (e) => {
    e.preventDefault();
    if (!totpCode.trim()) {
      setErrors({ totpCode: 'Please enter the verification code' });
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await verify2FALogin(twoFactorData.tempToken, totpCode.trim());
      if (res.success) {
        showToast(res.message || 'Verification successful', 'success');
        setTimeout(() => {
          authLogin(res.data.userId, res.data.accessToken, res.data.role);
          navigate(res.data.role === 'super_admin' ? '/admin' : '/');
        }, 800);
      }
    } catch (err) {
      const message = err.response?.data?.message || 'Invalid verification code. Please try again.';
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div className="auth-form-card fade-in">
      {/* Mobile-only Brand Header */}
      <div className="mobile-brand-header">
        <div className="mobile-logo-icon">₹</div>
        <span className="mobile-logo-text">Paisaa<span className="accent">Tracker</span></span>
      </div>

      {twoFactorData ? (
        <div className="two-factor-view fade-in">
          <div className="two-factor-badge-header">
            <div className="two-factor-icon-circle">
              <MdSecurity size={24} />
            </div>
            <div>
              <h2 className="auth-form-title" style={{ fontSize: '1.5rem', marginBottom: '4px' }}>
                Two-Factor Security
              </h2>
              <p className="auth-form-subtitle">
                {useBackupCode 
                  ? 'Enter an 8-character emergency backup code'
                  : 'Enter the 6-digit code from Microsoft or Google Authenticator'}
              </p>
            </div>
          </div>

          <form onSubmit={handleTwoFactorSubmit} className="auth-main-form" style={{ marginTop: '1.25rem' }}>
            <div className="auth-form-group">
              <label className="input-label">
                {useBackupCode ? 'Backup Recovery Code' : '6-Digit Authenticator Code'}
              </label>
              <div className={`input-wrapper ${errors.totpCode ? 'error' : ''} ${!useBackupCode ? 'totp-input-wrapper' : ''}`}>
                <MdKey className="input-icon" size={20} />
                <input
                  type="text"
                  autoFocus
                  placeholder={useBackupCode ? "ABCD-1234" : "000000"}
                  maxLength={useBackupCode ? 12 : 6}
                  value={totpCode}
                  onChange={(e) => {
                    setTotpCode(e.target.value.toUpperCase());
                    if (errors.totpCode) setErrors({ ...errors, totpCode: null });
                  }}
                />
              </div>
              {errors.totpCode && <span className="error-text">{errors.totpCode}</span>}
            </div>

            <div className="two-factor-actions-row">
              <button
                type="button"
                className="two-factor-toggle-btn"
                onClick={() => {
                  setUseBackupCode(!useBackupCode);
                  setTotpCode('');
                  setErrors({});
                }}
              >
                {useBackupCode ? 'Use Authenticator App instead' : 'Lost phone? Use a backup code'}
              </button>

              <button
                type="button"
                className="two-factor-back-btn"
                onClick={() => {
                  setTwoFactorData(null);
                  setTotpCode('');
                  setErrors({});
                }}
              >
                Cancel
              </button>
            </div>

            <button type="submit" className="auth-submit-button" disabled={isSubmitting}>
              {isSubmitting ? (
                <span className="spinner-loader"></span>
              ) : (
                <>
                  <span>Verify & Sign In</span>
                  <MdArrowForward size={18} />
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="auth-header-section">
            <h2 className="auth-form-title">
              {view === 'login' && 'Welcome back'}
              {view === 'signup' && 'Create your account'}
              {view === 'forgot' && 'Reset your password'}
            </h2>
            <p className="auth-form-subtitle">
              {view === 'login' && 'Sign in to continue managing your finances smarter.'}
              {view === 'signup' && 'Join active users taking control of their money.'}
              {view === 'forgot' && 'Enter your email address to receive a password reset link.'}
            </p>
          </div>

          {/* Social Login Buttons (Google & GitHub) */}
          {view !== 'forgot' && (
            <div className="social-auth-container">
              <div className="google-login-btn-wrapper">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => showToast('Google Login Failed', 'error')}
                  theme="outline"
                  shape="rectangular"
                  size="large"
                  text="continue_with"
                  width="100%"
                  useOneTap={false}
                />
              </div>
              <button
                type="button"
                className="github-login-btn"
                onClick={() => showToast('GitHub Login is available via OAuth setup', 'info')}
              >
                <FaGithub size={18} />
                <span>Continue with GitHub</span>
              </button>
            </div>
          )}

          {view !== 'forgot' && (
            <div className="auth-separator">
              <hr /> <span>or sign in with email</span> <hr />
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="auth-main-form">
            {view === 'signup' && (
              <div className="auth-form-group">
                <label className="input-label">Full Name</label>
                <div className={`input-wrapper ${errors.displayName ? 'error' : ''}`}>
                  <MdOutlinePerson className="input-icon" size={20} />
                  <input
                    type="text"
                    placeholder="Priya Sharma"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      if (errors.displayName) setErrors({ ...errors, displayName: null });
                    }}
                  />
                </div>
                {errors.displayName && <span className="error-text">{errors.displayName}</span>}
              </div>
            )}

            <div className="auth-form-group">
              <label className="input-label">Email Address</label>
              <div className={`input-wrapper ${errors.email ? 'error' : ''}`}>
                <MdOutlineEmail className="input-icon" size={20} />
                <input
                  type="email"
                  placeholder="priya.sharma@gmail.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: null });
                  }}
                />
              </div>
              {errors.email && <span className="error-text">{errors.email}</span>}
            </div>

            {view !== 'forgot' && (
              <div className="auth-form-group">
                <label className="input-label">Password</label>
                <div className={`input-wrapper ${errors.password ? 'error' : ''}`}>
                  <MdOutlineLock className="input-icon" size={20} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors({ ...errors, password: null });
                    }}
                  />
                  <span className="toggle-icon" onClick={togglePasswordVisibility}>
                    {showPassword ? <MdVisibility /> : <MdVisibilityOff />}
                  </span>
                </div>
                {errors.password && <span className="error-text">{errors.password}</span>}
              </div>
            )}

            {/* Remember Me & Forgot Password Row */}
            {view === 'login' && (
              <div className="auth-options-row">
                <label className="checkbox-container">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span className="checkmark"></span>
                  <span className="checkbox-text">Remember me</span>
                </label>
                <button type="button" className="forgot-pass-btn" onClick={() => onSwitchView('forgot')}>
                  Forgot password?
                </button>
              </div>
            )}

            <button type="submit" className="auth-submit-button" disabled={isSubmitting}>
              {isSubmitting ? (
                <span className="spinner-loader"></span>
              ) : (
                <>
                  <span>
                    {view === 'login' && 'Sign In to PaisaaTracker'}
                    {view === 'signup' && 'Create Free Account'}
                    {view === 'forgot' && 'Send Reset Link'}
                  </span>
                  <MdArrowForward size={18} />
                </>
              )}
            </button>
          </form>

          {/* View Switcher Footer */}
          <div className="auth-form-footer">
            {view === 'login' && (
              <p>
                New to Paisaatracker?{' '}
                <button type="button" className="switch-view-link" onClick={() => onSwitchView('signup')}>
                  Create free account
                </button>
              </p>
            )}
            {view === 'signup' && (
              <p>
                Already have an account?{' '}
                <button type="button" className="switch-view-link" onClick={() => onSwitchView('login')}>
                  Sign in to your account
                </button>
              </p>
            )}
            {view === 'forgot' && (
              <p>
                <button type="button" className="switch-view-link" onClick={() => onSwitchView('login')}>
                  ← Back to Sign In
                </button>
              </p>
            )}
          </div>
        </>
      )}


      {/* Security & Compliance Badges */}
      <div className="security-badges-row">
        <span className="badge-item"><MdVerifiedUser size={14} /> 256-bit SSL</span>
        <span className="badge-item"><MdLockOutline size={14} /> End-to-End Encrypted</span>
      </div>

      {apkUrl && (
        <div className="apk-download-wrapper">
          <a href={apkUrl} target="_blank" rel="noopener noreferrer" className="apk-download-link">
            <MdAndroid size={18} style={{ marginRight: '6px' }} />
            Download Android App (APK)
          </a>
        </div>
      )}

      <Toast show={toast.show} message={toast.message} type={toast.type} />
    </div>
  );
};

export default AuthForm;
