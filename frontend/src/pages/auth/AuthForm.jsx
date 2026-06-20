// frontend/src/pages/auth/AuthForm.jsx
import { MdOutlineEmail, MdOutlineLock, MdOutlinePerson, MdVisibility, MdVisibilityOff, MdAndroid } from 'react-icons/md';
import React, { useState, useEffect } from 'react';
import './AuthForm.css';
import Toast from '../../components/Toast';
import { login, signup, forgotPassword, googleLogin as apiGoogleLogin, getApkUrl } from '../../apis/authApi';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GoogleLogin } from '@react-oauth/google';

const AuthForm = ({ view, onSwitchView }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [apkUrl, setApkUrl] = useState(null);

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
      newErrors.email = 'Email is required';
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
        showToast(res.message, 'success');
        setTimeout(() => {
          authLogin(res.data.userId, res.data.accessToken, res.data.role);
          navigate('/');
        }, 2000);
      }
    } catch (err) {
      const message = err.response?.data?.message || 'Google Login failed';
      showToast(message, 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      let res;
      if (view === 'login') {
        res = await login(email, password);
        if (res.success) {
          showToast(res.message, 'success');
          setTimeout(() => {
            authLogin(res.data.userId, res.data.accessToken, res.data.role);
            navigate('/');
          }, 2000);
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
    }
  };

  return (
    <div className="auth-form-container">
      <div className="auth-header-section">
        <h2 className="auth-form-title">
          <span style={{ color: 'var(--primary-color)' }}>Paisaa</span>tracker
        </h2>
        {view === 'signup' && <h3 className="auth-form-section-title">Create Account</h3>}
        <p className="auth-form-subtitle">
          {view === 'login' && 'Manage your finances seamlessly'}
          {view === 'signup' && 'Start your financial journey with us'}
          {view === 'forgot' && 'Reset Password'}
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {view === 'signup' && (
          <div className="auth-form-group">
            <div className={`input-wrapper ${errors.displayName ? 'error' : ''}`}>
              <MdOutlinePerson className="input-icon" size={20} />
              <input
                type="text"
                placeholder="Full Name"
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
          {view === 'login' && <label className="input-label">Email Address</label>}
          <div className={`input-wrapper ${errors.email ? 'error' : ''}`}>
            <MdOutlineEmail className="input-icon" size={20} />
            <input
              type="email"
              placeholder={view === 'login' ? "rahulkumar@example.com" : "Email Address"}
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
            {view === 'login' && <label className="input-label">Password</label>}
            <div className={`input-wrapper ${errors.password ? 'error' : ''}`}>
              <MdOutlineLock className="input-icon" size={20} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder={view === 'login' ? "••••••••••••" : "Password"}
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

        {view === 'login' && (
          <div className="forgot-pass-container">
            <button type="button" className="forgot-pass-text" onClick={() => onSwitchView('forgot')}>
              Forgot Password?
            </button>
          </div>
        )}

        <button type="submit" className="auth-form-button">
          {view === 'login' && 'Log In'}
          {view === 'signup' && 'Sign Up'}
          {view === 'forgot' && 'Send reset link'}
        </button>
      </form>

      {view !== 'forgot' && (
        <>
          <div className="google-login-separator">
            <hr /> <span>Or continue with</span> <hr />
          </div>

          <div className="google-login-wrapper">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => showToast('Google Login Failed', 'error')}
              theme="outline"
              shape="pill"
              size="large"
              text="continue_with"
              width="100%"
              useOneTap={false}
            />
          </div>
        </>
      )}

      <div className="auth-form-footer">
        {view === 'login' && (
          <p>
            Don't have an account?{' '}
            <button type="button" onClick={() => onSwitchView('signup')}>Sign Up</button>
          </p>
        )}
        {view === 'signup' && (
          <p>
            Already have an account?{' '}
            <button type="button" onClick={() => onSwitchView('login')}>Sign In</button>
          </p>
        )}
        {view === 'forgot' && (
          <p>
            <button type="button" onClick={() => onSwitchView('login')}>Back to Sign In</button>
          </p>
        )}
      </div>

      {apkUrl && (
        <div className="apk-download-wrapper">
          <a href={apkUrl} target="_blank" rel="noopener noreferrer" className="apk-download-link">
            <MdAndroid size={20} style={{ marginRight: '8px' }} />
            Download Android App (APK)
          </a>
        </div>
      )}
      
      <Toast show={toast.show} message={toast.message} type={toast.type} />
    </div>
  );
};

export default AuthForm;
