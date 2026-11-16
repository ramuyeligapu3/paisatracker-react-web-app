// frontend/src/pages/admin/AdminSecurity.jsx
import React, { useState, useEffect } from 'react';
import { 
    MdSecurity, 
    MdVerifiedUser, 
    MdQrCode, 
    MdContentCopy, 
    MdCheck, 
    MdLockOutline, 
    MdWarning, 
    MdDownload, 
    MdRefresh, 
    MdClose,
    MdSmartphone,
    MdVpnKey,
    MdShield
} from 'react-icons/md';
import { 
    getAdmin2FAStatus, 
    setupAdmin2FA, 
    enableAdmin2FA, 
    disableAdmin2FA, 
    regenerateAdminBackupCodes 
} from '../../apis/adminApi';
import Toast from '../../components/Toast';
import './AdminSecurity.css';

const AdminSecurity = () => {
    const [statusLoading, setStatusLoading] = useState(true);
    const [twoFactorStatus, setTwoFactorStatus] = useState({ enabled: false, backupCodesCount: 0 });
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

    // Setup Modal State
    const [showSetupModal, setShowSetupModal] = useState(false);
    const [setupData, setSetupData] = useState(null); // { secret, otpauthUrl, qrCode, email }
    const [setupCode, setSetupCode] = useState('');
    const [activating, setActivating] = useState(false);
    const [copiedSecret, setCopiedSecret] = useState(false);

    // Backup Codes Modal State
    const [showBackupModal, setShowBackupModal] = useState(false);
    const [backupCodes, setBackupCodes] = useState([]);
    const [copiedBackup, setCopiedBackup] = useState(false);

    // Disable Modal State
    const [showDisableModal, setShowDisableModal] = useState(false);
    const [disablePassword, setDisablePassword] = useState('');
    const [disableCode, setDisableCode] = useState('');
    const [disabling, setDisabling] = useState(false);

    // Regenerate Codes State
    const [showRegenModal, setShowRegenModal] = useState(false);
    const [regenCode, setRegenCode] = useState('');
    const [regenerating, setRegenerating] = useState(false);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type }), 3500);
    };

    const fetchStatus = async () => {
        try {
            setStatusLoading(true);
            const res = await getAdmin2FAStatus();
            if (res.success && res.data) {
                setTwoFactorStatus(res.data);
            }
        } catch (err) {
            console.error('Failed to fetch 2FA status:', err);
        } finally {
            setStatusLoading(false);
        }
    };

    useEffect(() => {
        fetchStatus();
    }, []);

    // Start Setup Flow
    const handleStartSetup = async () => {
        try {
            setActivating(true);
            const res = await setupAdmin2FA();
            if (res.success && res.data) {
                setSetupData(res.data);
                setSetupCode('');
                setCopiedSecret(false);
                setShowSetupModal(true);
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to initiate 2FA setup';
            showToast(msg, 'error');
        } finally {
            setActivating(false);
        }
    };

    // Confirm & Activate 2FA
    const handleConfirmEnable = async (e) => {
        e.preventDefault();
        if (!setupCode.trim() || setupCode.trim().length !== 6) {
            showToast('Please enter the 6-digit code from your authenticator app', 'error');
            return;
        }

        try {
            setActivating(true);
            const res = await enableAdmin2FA(setupData.secret, setupCode.trim());
            if (res.success) {
                showToast(res.message || '2FA enabled successfully!', 'success');
                setShowSetupModal(false);
                setBackupCodes(res.data?.backupCodes || []);
                setShowBackupModal(true);
                fetchStatus();
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Invalid verification code. Check your app clock and try again.';
            showToast(msg, 'error');
        } finally {
            setActivating(false);
        }
    };

    // Copy Secret to Clipboard
    const handleCopySecret = () => {
        if (!setupData?.secret) return;
        navigator.clipboard.writeText(setupData.secret);
        setCopiedSecret(true);
        showToast('Secret key copied to clipboard!', 'success');
        setTimeout(() => setCopiedSecret(false), 2500);
    };

    // Copy All Backup Codes
    const handleCopyBackupCodes = () => {
        if (!backupCodes.length) return;
        const text = `PaisaTracker SuperAdmin Emergency Backup Codes:\n\n${backupCodes.join('\n')}\n\n* Each code can be used once. Keep these strictly confidential.`;
        navigator.clipboard.writeText(text);
        setCopiedBackup(true);
        showToast('Backup recovery codes copied!', 'success');
        setTimeout(() => setCopiedBackup(false), 2500);
    };

    // Download Backup Codes as .txt
    const handleDownloadBackupCodes = () => {
        if (!backupCodes.length) return;
        const content = `PaisaTracker SuperAdmin Emergency Backup Codes\n==============================================\nGenerated at: ${new Date().toISOString()}\n\n${backupCodes.join('\n')}\n\nNotes:\n- Each code is single-use only.\n- Use a code if you lose access to Microsoft or Google Authenticator.\n- Keep this file in an encrypted or physical vault.`;
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `paisatracker-admin-backup-codes-${Date.now()}.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast('Backup codes downloaded', 'success');
    };

    // Disable 2FA
    const handleDisable2FA = async (e) => {
        e.preventDefault();
        if (!disablePassword || !disableCode.trim()) {
            showToast('Please enter both your account password and the 6-digit code', 'error');
            return;
        }

        try {
            setDisabling(true);
            const res = await disableAdmin2FA(disablePassword, disableCode.trim());
            if (res.success) {
                showToast(res.message || 'Two-Factor Authentication disabled', 'info');
                setShowDisableModal(false);
                setDisablePassword('');
                setDisableCode('');
                fetchStatus();
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to disable 2FA. Verify password and code.';
            showToast(msg, 'error');
        } finally {
            setDisabling(false);
        }
    };

    // Regenerate Backup Codes
    const handleRegenerateCodes = async (e) => {
        e.preventDefault();
        if (!regenCode.trim()) {
            showToast('Please enter your 6-digit authenticator code', 'error');
            return;
        }

        try {
            setRegenerating(true);
            const res = await regenerateAdminBackupCodes(regenCode.trim());
            if (res.success && res.data?.backupCodes) {
                showToast(res.message || 'Fresh backup codes generated', 'success');
                setShowRegenModal(false);
                setRegenCode('');
                setBackupCodes(res.data.backupCodes);
                setShowBackupModal(true);
                fetchStatus();
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Invalid 6-digit authenticator code';
            showToast(msg, 'error');
        } finally {
            setRegenerating(false);
        }
    };

    return (
        <div className="tab-pane fade-in admin-security-page">
            {/* ── Page Header ── */}
            <div className="admin-panel-card">
                <div className="panel-card-header">
                    <div className="security-title-row">
                        <div className="shield-icon-wrapper">
                            <MdShield size={28} color="var(--primary-color)" />
                        </div>
                        <div>
                            <h3>SuperAdmin Two-Factor Authentication (2FA)</h3>
                            <p className="panel-sub-text">
                                Protect your SuperAdmin portal against password theft and unauthorized access using Time-based One-Time Passwords (TOTP).
                            </p>
                        </div>
                    </div>
                </div>

                {/* ── Status Banner ── */}
                <div className={`two-factor-status-card ${twoFactorStatus.enabled ? 'status-active' : 'status-inactive'}`}>
                    <div className="status-icon-col">
                        {twoFactorStatus.enabled ? (
                            <MdVerifiedUser size={48} className="shield-success" />
                        ) : (
                            <MdWarning size={48} className="shield-warning" />
                        )}
                    </div>
                    <div className="status-info-col">
                        <div className="status-badge-row">
                            <span className={`status-pill ${twoFactorStatus.enabled ? 'pill-enabled' : 'pill-disabled'}`}>
                                {twoFactorStatus.enabled ? '2FA ACTIVE & ENFORCED' : '2FA NOT ENABLED'}
                            </span>
                            {twoFactorStatus.enabled && (
                                <span className="backup-codes-counter">
                                    {twoFactorStatus.backupCodesCount} Backup Codes Remaining
                                </span>
                            )}
                        </div>
                        <h4 className="status-headline">
                            {twoFactorStatus.enabled 
                                ? 'Your SuperAdmin workspace is secured with an Authenticator App' 
                                : 'Your account currently relies on password authentication alone'}
                        </h4>
                        <p className="status-description">
                            {twoFactorStatus.enabled
                                ? 'Sign-ins require both your SuperAdmin password and a dynamic 6-digit verification code generated by Microsoft Authenticator, Google Authenticator, or another TOTP client.'
                                : 'We strongly recommend enabling 2FA. Even if your password is compromised, attackers cannot access the SuperAdmin panel without physical access to your authenticator app.'}
                        </p>

                        <div className="status-actions-row">
                            {!twoFactorStatus.enabled ? (
                                <button 
                                    className="admin-primary-btn enable-2fa-btn"
                                    onClick={handleStartSetup}
                                    disabled={activating}
                                >
                                    <MdVpnKey size={18} />
                                    <span>{activating ? 'Generating Setup Key...' : 'Set Up Authenticator App'}</span>
                                </button>
                            ) : (
                                <div className="btn-group">
                                    <button 
                                        className="admin-secondary-btn"
                                        onClick={() => setShowRegenModal(true)}
                                    >
                                        <MdRefresh size={18} />
                                        <span>Regenerate Backup Codes</span>
                                    </button>
                                    <button 
                                        className="admin-danger-btn"
                                        onClick={() => setShowDisableModal(true)}
                                    >
                                        <MdLockOutline size={18} />
                                        <span>Disable 2FA</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* ── Supported Authenticator Apps ── */}
                <div className="supported-apps-section">
                    <h4 className="section-subheading">Compatible Authenticator Apps (RFC 6238 Standard)</h4>
                    <p className="section-explainer">
                        Any app that supports Time-based One-Time Passwords (TOTP) can be used. You do not need to configure anything special:
                    </p>

                    <div className="apps-grid">
                        <div className="app-card">
                            <div className="app-icon-badge microsoft-bg">MS</div>
                            <div className="app-details">
                                <h5>Microsoft Authenticator</h5>
                                <p>Tap <strong>+</strong> &rarr; <strong>Other account</strong> &rarr; Scan QR code.</p>
                                <span className="app-tag">Recommended for Enterprise</span>
                            </div>
                        </div>

                        <div className="app-card">
                            <div className="app-icon-badge google-bg">G</div>
                            <div className="app-details">
                                <h5>Google Authenticator</h5>
                                <p>Tap <strong>+</strong> &rarr; <strong>Scan a QR code</strong> (or Enter a setup key).</p>
                                <span className="app-tag">Universal & Lightweight</span>
                            </div>
                        </div>

                        <div className="app-card">
                            <div className="app-icon-badge authy-bg">🔑</div>
                            <div className="app-details">
                                <h5>1Password / Bitwarden / Authy</h5>
                                <p>Add as a one-time password item in your password manager vault.</p>
                                <span className="app-tag">Auto-fill Support</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Modal: 2FA Setup Flow ── */}
            {showSetupModal && setupData && (
                <div className="admin-modal-backdrop fade-in" onClick={() => setShowSetupModal(false)}>
                    <div className="admin-modal-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-dialog-header">
                            <div className="modal-title-wrap">
                                <MdSmartphone size={24} color="var(--primary-color)" />
                                <h3>Connect Authenticator App</h3>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowSetupModal(false)}>
                                <MdClose size={20} />
                            </button>
                        </div>

                        <div className="modal-dialog-body">
                            <div className="setup-steps-list">
                                <div className="setup-step-item">
                                    <span className="step-number">1</span>
                                    <div className="step-content">
                                        <p>Scan this QR code with <strong>Microsoft Authenticator</strong> or <strong>Google Authenticator</strong>:</p>
                                        <div className="qr-code-frame">
                                            {setupData.qrCode ? (
                                                <img 
                                                    src={setupData.qrCode} 
                                                    alt="Authenticator QR Code" 
                                                    className="qr-image-display" 
                                                />
                                            ) : (
                                                <div className="qr-fallback-box">
                                                    <MdQrCode size={90} color="var(--primary-color)" />
                                                    <p>Use the manual secret key below</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="setup-step-item">
                                    <span className="step-number">2</span>
                                    <div className="step-content">
                                        <p>Or manually enter this secret setup key in your app:</p>
                                        <div className="secret-key-display-box">
                                            <code>{setupData.secret}</code>
                                            <button 
                                                type="button" 
                                                className="copy-secret-btn" 
                                                onClick={handleCopySecret}
                                                title="Copy Secret"
                                            >
                                                {copiedSecret ? <MdCheck size={18} color="#10B981" /> : <MdContentCopy size={18} />}
                                                <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                                            </button>
                                        </div>
                                        <small className="key-hint">Account: {setupData.email} | Issuer: PaisaTracker</small>
                                    </div>
                                </div>

                                <div className="setup-step-item">
                                    <span className="step-number">3</span>
                                    <div className="step-content">
                                        <p>Enter the 6-digit verification code currently shown in your app:</p>
                                        <form onSubmit={handleConfirmEnable} className="verification-form">
                                            <div className="code-input-wrapper">
                                                <input
                                                    type="text"
                                                    autoFocus
                                                    placeholder="000000"
                                                    maxLength={6}
                                                    value={setupCode}
                                                    onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, ''))}
                                                    className="six-digit-input"
                                                />
                                            </div>

                                            <button 
                                                type="submit" 
                                                className="admin-primary-btn activate-btn" 
                                                disabled={activating || setupCode.length !== 6}
                                            >
                                                {activating ? 'Verifying...' : 'Activate 2FA Protection'}
                                            </button>
                                        </form>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Modal: Emergency Backup Codes Display ── */}
            {showBackupModal && (
                <div className="admin-modal-backdrop fade-in" onClick={() => setShowBackupModal(false)}>
                    <div className="admin-modal-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-dialog-header">
                            <div className="modal-title-wrap">
                                <MdVerifiedUser size={24} color="#10B981" />
                                <h3>Save Emergency Backup Codes</h3>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowBackupModal(false)}>
                                <MdClose size={20} />
                            </button>
                        </div>

                        <div className="modal-dialog-body">
                            <div className="backup-warning-banner">
                                <MdWarning size={22} color="#F59E0B" />
                                <p>
                                    If you lose your mobile phone or authenticator app, each of these one-time codes can be used to log in. 
                                    Store them in a secure password manager or safe place.
                                </p>
                            </div>

                            <div className="backup-codes-grid">
                                {backupCodes.map((code, idx) => (
                                    <div key={idx} className="backup-code-chip">
                                        <span className="chip-index">{idx + 1}.</span>
                                        <code className="chip-value">{code}</code>
                                    </div>
                                ))}
                            </div>

                            <div className="backup-actions-bar">
                                <button className="admin-secondary-btn" onClick={handleCopyBackupCodes}>
                                    {copiedBackup ? <MdCheck size={18} color="#10B981" /> : <MdContentCopy size={18} />}
                                    <span>{copiedBackup ? 'Copied All Codes' : 'Copy All Codes'}</span>
                                </button>
                                <button className="admin-primary-btn" onClick={handleDownloadBackupCodes}>
                                    <MdDownload size={18} />
                                    <span>Download .TXT</span>
                                </button>
                            </div>

                            <div className="modal-footer-confirm">
                                <button 
                                    className="confirm-saved-btn" 
                                    onClick={() => setShowBackupModal(false)}
                                >
                                    I Have Saved My Backup Codes
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Modal: Disable 2FA ── */}
            {showDisableModal && (
                <div className="admin-modal-backdrop fade-in" onClick={() => setShowDisableModal(false)}>
                    <div className="admin-modal-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-dialog-header">
                            <div className="modal-title-wrap">
                                <MdWarning size={24} color="#EF4444" />
                                <h3>Disable Two-Factor Authentication</h3>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowDisableModal(false)}>
                                <MdClose size={20} />
                            </button>
                        </div>

                        <div className="modal-dialog-body">
                            <p className="disable-warning-text">
                                Disabling 2FA reduces your SuperAdmin portal security to password-only protection. 
                                To confirm this action, please enter your SuperAdmin account password and current authenticator code.
                            </p>

                            <form onSubmit={handleDisable2FA} className="disable-form">
                                <div className="form-group-item">
                                    <label>SuperAdmin Password</label>
                                    <input
                                        type="password"
                                        placeholder="Enter your account password"
                                        value={disablePassword}
                                        onChange={(e) => setDisablePassword(e.target.value)}
                                        className="admin-form-input"
                                        required
                                    />
                                </div>

                                <div className="form-group-item">
                                    <label>6-Digit Authenticator Code (or Backup Code)</label>
                                    <input
                                        type="text"
                                        placeholder="000000"
                                        value={disableCode}
                                        onChange={(e) => setDisableCode(e.target.value)}
                                        className="admin-form-input"
                                        required
                                    />
                                </div>

                                <div className="modal-buttons-row">
                                    <button 
                                        type="button" 
                                        className="admin-secondary-btn" 
                                        onClick={() => setShowDisableModal(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        type="submit" 
                                        className="admin-danger-btn"
                                        disabled={disabling}
                                    >
                                        {disabling ? 'Disabling...' : 'Confirm & Disable 2FA'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Modal: Regenerate Backup Codes ── */}
            {showRegenModal && (
                <div className="admin-modal-backdrop fade-in" onClick={() => setShowRegenModal(false)}>
                    <div className="admin-modal-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-dialog-header">
                            <div className="modal-title-wrap">
                                <MdRefresh size={24} color="var(--primary-color)" />
                                <h3>Regenerate Backup Codes</h3>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowRegenModal(false)}>
                                <MdClose size={20} />
                            </button>
                        </div>

                        <div className="modal-dialog-body">
                            <p className="regen-warning-text">
                                Generating a new set of backup codes will permanently invalidate any unused backup codes you previously saved.
                            </p>

                            <form onSubmit={handleRegenerateCodes} className="regen-form">
                                <div className="form-group-item">
                                    <label>Enter 6-Digit Code from Authenticator App</label>
                                    <input
                                        type="text"
                                        placeholder="000000"
                                        maxLength={6}
                                        value={regenCode}
                                        onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, ''))}
                                        className="admin-form-input"
                                        required
                                    />
                                </div>

                                <div className="modal-buttons-row">
                                    <button 
                                        type="button" 
                                        className="admin-secondary-btn" 
                                        onClick={() => setShowRegenModal(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        type="submit" 
                                        className="admin-primary-btn"
                                        disabled={regenerating || regenCode.length !== 6}
                                    >
                                        {regenerating ? 'Generating...' : 'Generate New Codes'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            <Toast show={toast.show} message={toast.message} type={toast.type} />
        </div>
    );
};

export default AdminSecurity;
