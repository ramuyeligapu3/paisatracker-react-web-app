// frontend/src/pages/auth/AuthForm.jsx
import { FaEye, FaEyeSlash } from 'react-icons/fa';
import React, { useState, useEffect } from 'react';
import './AuthForm.css';
import Toast from '../../components/Toast';
import { login, signup, forgotPassword, googleLogin as apiGoogleLogin } from '../../apis/authApi';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GoogleLogin } from '@react-oauth/google';

const AuthForm = ({ view, onSwitchView }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const { login: authLogin } = useAuth();

  // Clear errors when switching between login/signup/forgot views
  useEffect(() => {
    setErrors({});
  }, [view]);

  const togglePasswordVisibility = () => setShowPassword((prev) => !prev);

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type }), 3000);
  };

  const validateForm = () => {
    let newErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
        res = await signup(email, password);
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
      <h2 className="auth-form-title">
        {view === 'login' && 'Sign in to your account'}
        {view === 'signup' && 'Create an account'}
        {view === 'forgot' && 'Reset Password'}
      </h2>

      <form onSubmit={handleSubmit} noValidate>
        <div className="auth-form-group">
          <label>Email Address</label>
          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors({ ...errors, email: null });
            }}
            className={errors.email ? 'error' : ''}
          />
          {errors.email && <span className="error-text">{errors.email}</span>}
        </div>

        {view !== 'forgot' && (
          <div className="auth-form-group password-group">
            <label>Password</label>
            <div className="password-input-wrapper">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors({ ...errors, password: null });
                }}
                className={errors.password ? 'error' : ''}
              />
              <span className="toggle-icon" onClick={togglePasswordVisibility}>
                {showPassword ? <FaEye /> : <FaEyeSlash />}
              </span>
            </div>
            {errors.password && <span className="error-text">{errors.password}</span>}
          </div>
        )}

        <button type="submit" className="auth-form-button">
          {view === 'login' && 'Sign In'}
          {view === 'signup' && 'Sign Up'}
          {view === 'forgot' && 'Send reset link'}
        </button>
      </form>

      {view !== 'forgot' && (
        <>
          <div className="google-login-separator">
            <hr /> <span>OR</span> <hr />
          </div>

          <div className="google-login-wrapper">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => showToast('Google Login Failed', 'error')}
              theme="outline"
              shape="pill"
              size="large"
              text="continue_with"
              width="100%" // Fluid width for mobile responsiveness
              useOneTap={false}
            />
          </div>
        </>
      )}

      <div className="auth-form-footer">
        {view === 'login' && (
          <>
            <p>
              Don't have an account?{' '}
              <button onClick={() => onSwitchView('signup')}>Sign up for free</button>
            </p>
            <p>
              <button onClick={() => onSwitchView('forgot')}>Forgot password?</button>
            </p>
          </>
        )}
        {view === 'signup' && (
          <p>
            Already have an account?{' '}
            <button onClick={() => onSwitchView('login')}>Sign in</button>
          </p>
        )}
        {view === 'forgot' && (
          <p>
            <button onClick={() => onSwitchView('login')}>Back to Sign In</button>
          </p>
        )}
      </div>

      <Toast show={toast.show} message={toast.message} type={toast.type} />
    </div>
  );
};

export default AuthForm;

