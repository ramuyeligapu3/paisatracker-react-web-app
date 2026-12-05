// frontend/src/pages/admin/AdminDashboard.jsx
import React, { useEffect, useState } from 'react';
import { 
    MdNotificationsActive, 
    MdPayment,
    MdDelete
} from "react-icons/md";
import { useLocation } from 'react-router-dom';
import Toast from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import './AdminDashboard.css';

import {
    getAdminStats,
    getAdminUsers,
    promoteUser,
    demoteUser,
    sendPushNotification,
    getAdminIntegrations,
    saveAdminIntegration,
    deleteAdminIntegration,
    getApkUrl,
    updateApkUrl,
    uploadApkFile,
    getAdminPlans,
    saveAdminPlan,
    deleteAdminPlan,
    getAdminPayments,
    verifyPaymentAdmin,
    refundPaymentAdmin,
    getBannerStorageStatus,
    getAdminBanners,
    createAdminBanner,
    updateAdminBanner,
    toggleAdminBanner,
    deleteAdminBanner
} from '../../apis/adminApi';

import AdminOverview from './AdminOverview';
import AdminUsers from './AdminUsers';
import AdminIntegrations from './AdminIntegrations';
import AdminAppSettings from './AdminAppSettings';
import AdminBroadcast from './AdminBroadcast';
import AdminPlans from './AdminPlans';
import AdminBanners from './AdminBanners';
import AdminPayments from './AdminPayments';
import AdminGatewayLogs from './AdminGatewayLogs';
import AdminSecurity from './AdminSecurity';

const AdminDashboard = () => {
    const location = useLocation();
    const { user: currentUserId } = useAuth();
    const [stats, setStats] = useState(null);
    const [users, setUsers] = useState([]);
    const [plans, setPlans] = useState([]);
    const [banners, setBanners] = useState([]);
    const [bannerStorageStatus, setBannerStorageStatus] = useState(null);
    const [bannerPlatformFilter, setBannerPlatformFilter] = useState('');
    const [bannerSearchQuery, setBannerSearchQuery] = useState('');
    const [savingBanner, setSavingBanner] = useState(false);
    const [payments, setPayments] = useState([]);
    const [paymentsTotal, setPaymentsTotal] = useState(0);
    const [paymentsPage, setPaymentsPage] = useState(1);
    const [statusFilter, setStatusFilter] = useState('');
    const [savingPlan, setSavingPlan] = useState(false);
    const [loading, setLoading] = useState(false);
    const [initialLoading, setInitialLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

    const getActiveTabFromPath = (path) => {
        if (path.includes('/admin/users')) return 'users';
        if (path.includes('/admin/plans')) return 'plans';
        if (path.includes('/admin/banners')) return 'banners';
        if (path.includes('/admin/payments')) return 'payments';
        if (path.includes('/admin/gateway-logs')) return 'gateway_logs';
        if (path.includes('/admin/integrations')) return 'integrations';
        if (path.includes('/admin/apk')) return 'app_settings';
        if (path.includes('/admin/broadcast')) return 'broadcast';
        if (path.includes('/admin/security')) return 'security';
        return 'overview';
    };

    const activeTab = getActiveTabFromPath(location.pathname);

    // Notification Modal States
    const [showModal, setShowModal] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [notificationTitle, setNotificationTitle] = useState('');
    const [notificationBody, setNotificationBody] = useState('');
    const [sending, setSending] = useState(false);

    // APK Settings State
    const [apkUrlInput, setApkUrlInput] = useState('');
    const [savingApkUrl, setSavingApkUrl] = useState(false);
    const [uploadingApk, setUploadingApk] = useState(false);

    // Integration Settings State
    const [integrations, setIntegrations] = useState({});
    const [savingProvider, setSavingProvider] = useState('');

    // Custom Integration Modal state
    const [showIntegrationModal, setShowIntegrationModal] = useState(false);
    const [newProviderName, setNewProviderName] = useState('');
    const [newProviderEnv, setNewProviderEnv] = useState('sandbox');
    const [newCreds, setNewCreds] = useState([{ key: '', value: '' }]);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type }), 3000);
    };

    const fetchUsers = async (page = 1) => {
        try {
            const data = await getAdminUsers(page, 10);
            if (data.success) {
                setUsers(data.data.users);
                setTotalPages(data.data.totalPages);
                setCurrentPage(data.data.page);
            }
        } catch (err) {
            // handle grace
        }
    };

    const fetchStats = async () => {
        try {
            const data = await getAdminStats();
            if (data.success) setStats(data.data);
        } catch (err) {
            console.error('Failed to load stats:', err);
        }
    };

    const fetchApkUrl = async () => {
        try {
            const data = await getApkUrl();
            if (data.success && data.apk_url) {
                setApkUrlInput(data.apk_url);
            }
        } catch (err) {
            console.error('Failed to load APK URL:', err);
        }
    };

    const fetchIntegrations = async () => {
        try {
            const data = await getAdminIntegrations();
            if (data.success && Array.isArray(data.data)) {
                const map = {};
                data.data.forEach(item => {
                    if (item.provider) {
                        map[item.provider] = {
                            enabled: item.enabled ?? false,
                            environment: item.environment || 'sandbox',
                            credentials: item.credentials || {}
                        };
                    }
                });
                setIntegrations(map);
            }
        } catch (err) {
            console.error('Failed to load integrations:', err);
        }
    };

    const fetchPlans = async () => {
        try {
            const data = await getAdminPlans();
            if (data.success && Array.isArray(data.data)) {
                setPlans(data.data);
            }
        } catch (err) {
            console.error('Failed to load plans:', err);
        }
    };

    const fetchBanners = async (platform = bannerPlatformFilter, search = bannerSearchQuery) => {
        try {
            const [bannersRes, storageRes] = await Promise.all([
                getAdminBanners(platform, search),
                getBannerStorageStatus().catch(() => null),
            ]);
            if (bannersRes?.success && Array.isArray(bannersRes.data)) {
                setBanners(bannersRes.data);
            }
            if (storageRes?.success && storageRes.data) {
                setBannerStorageStatus(storageRes.data);
            }
        } catch (err) {
            console.error('Failed to load banners:', err);
        }
    };

    const fetchPayments = async (pPage = 1, pFilter = statusFilter) => {
        try {
            const data = await getAdminPayments(pPage, 20, pFilter);
            if (data.success && data.data) {
                setPayments(data.data.payments || []);
                setPaymentsTotal(data.data.total || 0);
            }
        } catch (err) {
            console.error('Failed to load payments:', err);
        }
    };

    const loadTabData = async () => {
        setLoading(true);
        try {
            if (activeTab === 'overview') {
                await Promise.all([fetchStats(), fetchIntegrations()]);
            } else if (activeTab === 'users' || activeTab === 'broadcast') {
                await fetchUsers(currentPage);
            } else if (activeTab === 'plans') {
                await fetchPlans();
            } else if (activeTab === 'banners') {
                await fetchBanners(bannerPlatformFilter, bannerSearchQuery);
            } else if (activeTab === 'payments') {
                await fetchPayments(paymentsPage, statusFilter);
            } else if (activeTab === 'integrations') {
                await fetchIntegrations();
            } else if (activeTab === 'app_settings') {
                await fetchApkUrl();
            }
        } catch (err) {
            console.error('Error fetching tab data:', err);
        } finally {
            setLoading(false);
            setInitialLoading(false);
        }
    };

    useEffect(() => {
        loadTabData();
    }, [activeTab, paymentsPage, statusFilter, bannerPlatformFilter, bannerSearchQuery]);

    const handleSaveBanner = async (bannerId, payload) => {
        setSavingBanner(true);
        try {
            const data = bannerId
                ? await updateAdminBanner(bannerId, payload)
                : await createAdminBanner(payload);

            if (data.success) {
                showToast(data.message || 'Banner saved successfully!');
                await fetchBanners(bannerPlatformFilter, bannerSearchQuery);
                return true;
            }
            showToast(data.message || 'Failed to save banner', 'error');
            return false;
        } catch (err) {
            showToast(err.response?.data?.message || 'Error saving banner', 'error');
            return false;
        } finally {
            setSavingBanner(false);
        }
    };

    const handleToggleBanner = async (bannerId) => {
        try {
            const data = await toggleAdminBanner(bannerId);
            if (data.success) {
                showToast(data.message || 'Banner status updated');
                setBanners(prev => prev.map(b => b.id === bannerId ? data.data : b));
            } else {
                showToast(data.message || 'Failed to toggle banner', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error updating banner status', 'error');
        }
    };

    const handleDeleteBanner = async (banner) => {
        if (!window.confirm(`Delete banner '${banner.title}' and remove its private S3 object?`)) return;
        try {
            const data = await deleteAdminBanner(banner.id);
            if (data.success) {
                showToast(data.message || 'Banner deleted');
                setBanners(prev => prev.filter(b => b.id !== banner.id));
            } else {
                showToast(data.message || 'Failed to delete banner', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error deleting banner', 'error');
        }
    };

    const handleSavePlan = async (planPayload) => {
        setSavingPlan(true);
        try {
            const data = await saveAdminPlan(planPayload);
            if (data.success) {
                showToast(data.message || 'Plan saved successfully!');
                await fetchPlans();
            } else {
                showToast(data.message || 'Failed to save plan', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error saving plan', 'error');
        } finally {
            setSavingPlan(false);
        }
    };

    const handleDeletePlan = async (planId) => {
        if (!window.confirm(`Are you sure you want to delete the '${planId}' plan?`)) return;
        try {
            const data = await deleteAdminPlan(planId);
            if (data.success) {
                showToast(data.message || 'Plan deleted successfully!');
                setPlans(plans.filter(p => p.plan_id !== planId));
            } else {
                showToast(data.message || 'Failed to delete plan', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error deleting plan', 'error');
        }
    };

    const handleSaveApkUrl = async () => {
        if (!apkUrlInput.trim()) {
            showToast('APK URL cannot be empty', 'error');
            return;
        }
        setSavingApkUrl(true);
        try {
            const data = await updateApkUrl(apkUrlInput.trim());
            if (data.success) {
                showToast('APK Build URL updated successfully!');
            } else {
                showToast(data.message || 'Failed to update URL', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error updating URL', 'error');
        } finally {
            setSavingApkUrl(false);
        }
    };

    const handleSaveIntegration = async (providerKey, updatedCredentials) => {
        const item = integrations[providerKey];
        if (!item) return;

        const credentialsToSave = updatedCredentials !== undefined ? updatedCredentials : item.credentials;

        setSavingProvider(providerKey);
        try {
            const data = await saveAdminIntegration({
                provider: providerKey,
                enabled: item.enabled,
                environment: item.environment,
                credentials: credentialsToSave
            });
            if (data.success) {
                showToast(`${providerKey.toUpperCase()} Integration saved successfully!`);
                setIntegrations(prev => ({
                    ...prev,
                    [providerKey]: {
                        ...prev[providerKey],
                        credentials: credentialsToSave
                    }
                }));
            } else {
                showToast(data.message || 'Failed to save integration', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error saving integration', 'error');
        } finally {
            setSavingProvider('');
        }
    };

    const handleDeleteIntegration = async (providerKey) => {
        if (!window.confirm(`Are you sure you want to delete the ${providerKey.toUpperCase()} integration?`)) return;
        try {
            const data = await deleteAdminIntegration(providerKey);
            if (data.success) {
                showToast(`${providerKey.toUpperCase()} integration deleted successfully!`);
                setIntegrations(prev => {
                    const copy = { ...prev };
                    delete copy[providerKey];
                    return copy;
                });
            } else {
                showToast(data.message || 'Delete failed', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error deleting integration', 'error');
        }
    };

    const handleCreateCustomIntegration = async (e) => {
        e.preventDefault();
        const formattedKey = newProviderName.trim().toLowerCase().replace(/\s+/g, '_');
        if (!formattedKey) {
            showToast('Provider name is required', 'error');
            return;
        }

        const credentialsObj = {};
        newCreds.forEach(c => {
            if (c.key.trim()) {
                credentialsObj[c.key.trim()] = c.value;
            }
        });

        try {
            const data = await saveAdminIntegration({
                provider: formattedKey,
                enabled: true,
                environment: newProviderEnv,
                credentials: credentialsObj
            });

            if (data.success) {
                showToast(`Custom integration '${formattedKey}' created!`);
                setIntegrations(prev => ({
                    ...prev,
                    [formattedKey]: {
                        enabled: true,
                        environment: newProviderEnv,
                        credentials: credentialsObj
                    }
                }));
                setShowIntegrationModal(false);
                setNewProviderName('');
                setNewProviderEnv('sandbox');
                setNewCreds([{ key: '', value: '' }]);
            } else {
                showToast(data.message || 'Failed to create integration', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error creating integration', 'error');
        }
    };

    const updateIntegrationState = (providerKey, field, value) => {
        setIntegrations(prev => ({
            ...prev,
            [providerKey]: {
                ...prev[providerKey],
                [field]: value
            }
        }));
    };

    const updateCredentialField = (providerKey, oldCredKey, newCredKey, value) => {
        setIntegrations(prev => {
            const currentCreds = { ...(prev[providerKey]?.credentials || {}) };
            if (oldCredKey && oldCredKey !== newCredKey) {
                delete currentCreds[oldCredKey];
            }
            if (newCredKey) {
                currentCreds[newCredKey] = value;
            }
            return {
                ...prev,
                [providerKey]: {
                    ...prev[providerKey],
                    credentials: currentCreds
                }
            };
        });
    };

    const addCredentialField = (providerKey) => {
        setIntegrations(prev => {
            const currentCreds = { ...(prev[providerKey]?.credentials || {}) };
            const newKeyName = `key_${Object.keys(currentCreds).length + 1}`;
            currentCreds[newKeyName] = '';
            return {
                ...prev,
                [providerKey]: {
                    ...prev[providerKey],
                    credentials: currentCreds
                }
            };
        });
    };

    const removeCredentialField = (providerKey, credKey) => {
        setIntegrations(prev => {
            const currentCreds = { ...(prev[providerKey]?.credentials || {}) };
            delete currentCreds[credKey];
            return {
                ...prev,
                [providerKey]: {
                    ...prev[providerKey],
                    credentials: currentCreds
                }
            };
        });
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!file.name.endsWith('.apk')) {
            showToast('Please select a valid .apk file', 'error');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        setUploadingApk(true);
        try {
            const data = await uploadApkFile(formData);
            if (data.success) {
                const newUrl = data.data.apkUrl;
                setApkUrlInput(newUrl);
                showToast('APK file uploaded and hosted successfully!');
            } else {
                showToast(data.message || 'Upload failed', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error uploading file', 'error');
        } finally {
            setUploadingApk(false);
        }
    };

    const handlePageChange = async (newPage) => {
        if (newPage < 1 || newPage > totalPages) return;
        setLoading(true);
        await fetchUsers(newPage);
        setLoading(false);
    };

    const handlePromote = async (userId) => {
        try {
            const data = await promoteUser(userId);
            if (data.success) {
                showToast(data.message);
                setUsers(users.map(u => u.id === userId ? { ...u, role: 'super_admin' } : u));
            }
        } catch (err) {
            showToast('Promotion failed', 'error');
        }
    };

    const handleDemote = async (userId) => {
        try {
            const data = await demoteUser(userId);
            if (data.success) {
                showToast(data.message);
                setUsers(users.map(u => u.id === userId ? { ...u, role: 'user' } : u));
            }
        } catch (err) {
            showToast('Demotion failed', 'error');
        }
    };

    const handleOpenModal = (userObj) => {
        setSelectedUser(userObj);
        setNotificationTitle('');
        setNotificationBody('');
        setShowModal(true);
    };

    const handleSendPush = async (e) => {
        e.preventDefault();
        if (!notificationTitle.trim() || !notificationBody.trim()) {
            showToast('Please fill out all fields', 'error');
            return;
        }
        setSending(true);
        try {
            const data = await sendPushNotification({
                userId: selectedUser.id,
                title: notificationTitle.trim(),
                body: notificationBody.trim()
            });
            if (data.success) {
                showToast('Push notification sent successfully!');
                setShowModal(false);
            } else {
                showToast(data.message || 'Failed to send notification', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.message || 'Error sending notification', 'error');
        } finally {
            setSending(false);
        }
    };

    /*
    // Global admin loading screen (disabled)
    if (initialLoading) return (
        <div className="admin-loading-wrapper">
            <div className="admin-spinner"></div>
            <p>Loading Console Details...</p>
        </div>
    );
    */

    const handleVerifyPayment = async (paymentId) => {
        try {
            showToast(`Verifying payment ${paymentId} with gateway...`);
            const data = await verifyPaymentAdmin(paymentId);
            if (data.success) {
                showToast(`Payment verified! New status: ${data.status}`);
                fetchPayments(paymentsPage, statusFilter);
            } else {
                showToast(data.error_message || 'Verification complete with no status change', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.detail || 'Failed to verify payment', 'error');
        }
    };

    const handleRefundPayment = async (paymentId, amount, reason) => {
        try {
            showToast(`Initiating refund for ${paymentId}...`);
            const data = await refundPaymentAdmin(paymentId, amount, reason);
            if (data.success) {
                showToast(`Refund processed successfully! Status: ${data.status}`);
                fetchPayments(paymentsPage, statusFilter);
            } else {
                showToast(data.message || 'Failed to refund payment', 'error');
            }
        } catch (err) {
            showToast(err.response?.data?.detail || 'Failed to initiate refund', 'error');
        }
    };

    return (
        <div className="admin-view-pane fade-in">
            {activeTab === 'overview' && (
                <AdminOverview 
                    stats={stats} 
                    users={users} 
                    integrations={integrations} 
                />
            )}

            {activeTab === 'users' && (
                <AdminUsers 
                    users={users}
                    currentUserId={currentUserId}
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={handlePageChange}
                    onPromote={handlePromote}
                    onDemote={handleDemote}
                    onOpenModal={handleOpenModal}
                />
            )}

            {activeTab === 'plans' && (
                <AdminPlans 
                    plans={plans}
                    savingPlan={savingPlan}
                    onSavePlan={handleSavePlan}
                    onDeletePlan={handleDeletePlan}
                    showToast={showToast}
                />
            )}

            {activeTab === 'banners' && (
                <AdminBanners
                    banners={banners}
                    storageStatus={bannerStorageStatus}
                    savingBanner={savingBanner}
                    onSaveBanner={handleSaveBanner}
                    onToggleBanner={handleToggleBanner}
                    onDeleteBanner={handleDeleteBanner}
                    platformFilter={bannerPlatformFilter}
                    onPlatformFilterChange={setBannerPlatformFilter}
                    searchQuery={bannerSearchQuery}
                    onSearchQueryChange={setBannerSearchQuery}
                    showToast={showToast}
                />
            )}

            {activeTab === 'payments' && (
                <AdminPayments 
                    payments={payments}
                    loading={loading}
                    total={paymentsTotal}
                    page={paymentsPage}
                    limit={20}
                    onPageChange={(newPage) => setPaymentsPage(newPage)}
                    statusFilter={statusFilter}
                    setStatusFilter={setStatusFilter}
                    onVerifyPayment={handleVerifyPayment}
                    onRefundPayment={handleRefundPayment}
                />
            )}

            {activeTab === 'gateway_logs' && (
                <AdminGatewayLogs />
            )}

            {activeTab === 'integrations' && (
                <AdminIntegrations 
                    integrations={integrations}
                    savingProvider={savingProvider}
                    onUpdateState={updateIntegrationState}
                    onUpdateCred={updateCredentialField}
                    onAddCred={addCredentialField}
                    onRemoveCred={removeCredentialField}
                    onSaveIntegration={handleSaveIntegration}
                    onDeleteIntegration={handleDeleteIntegration}
                    onOpenModal={() => setShowIntegrationModal(true)}
                />
            )}

            {activeTab === 'app_settings' && (
                <AdminAppSettings 
                    apkUrlInput={apkUrlInput}
                    setApkUrlInput={setApkUrlInput}
                    savingApkUrl={savingApkUrl}
                    uploadingApk={uploadingApk}
                    onSaveApkUrl={handleSaveApkUrl}
                    onFileChange={handleFileChange}
                />
            )}

            {activeTab === 'broadcast' && (
                <AdminBroadcast 
                    users={users}
                    selectedUser={selectedUser}
                    setSelectedUser={setSelectedUser}
                    notificationTitle={notificationTitle}
                    setNotificationTitle={setNotificationTitle}
                    notificationBody={notificationBody}
                    setNotificationBody={setNotificationBody}
                    sending={sending}
                    onSendPush={handleSendPush}
                />
            )}

            {activeTab === 'security' && (
                <AdminSecurity />
            )}


            {/* Toast Notification */}
            <Toast show={toast.show} message={toast.message} type={toast.type} />

            {/* Direct Push Modal */}
            {showModal && (
                <div className="admin-modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdNotificationsActive size={24} color="var(--primary-color)" />
                                Send Targeted Push Notification
                            </h2>
                            <button className="close-modal-btn" onClick={() => setShowModal(false)}>&times;</button>
                        </div>
                        <form onSubmit={handleSendPush} className="admin-modal-form">
                            <div className="form-group">
                                <label>Target Recipient</label>
                                <input
                                    type="text"
                                    value={selectedUser?.email || 'All Users'}
                                    readOnly
                                    className="admin-form-input disabled"
                                />
                            </div>
                            <div className="form-group">
                                <label>Notification Title</label>
                                <input
                                    type="text"
                                    placeholder="Alert Title..."
                                    value={notificationTitle}
                                    onChange={(e) => setNotificationTitle(e.target.value)}
                                    className="admin-form-input"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Message Body</label>
                                <textarea
                                    placeholder="Alert body text..."
                                    value={notificationBody}
                                    onChange={(e) => setNotificationBody(e.target.value)}
                                    rows="4"
                                    className="admin-form-input"
                                    required
                                />
                            </div>
                            <div className="admin-modal-actions">
                                <button type="button" className="admin-sec-btn" onClick={() => setShowModal(false)}>Cancel</button>
                                <button type="submit" className="admin-primary-btn" disabled={sending}>
                                    {sending ? 'Sending...' : 'Send Notification'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Add Custom Integration Modal */}
            {showIntegrationModal && (
                <div className="admin-modal-overlay" onClick={() => setShowIntegrationModal(false)}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdPayment size={24} color="var(--primary-color)" />
                                Add New Custom Integration / Gateway
                            </h2>
                            <button className="close-modal-btn" onClick={() => setShowIntegrationModal(false)}>&times;</button>
                        </div>
                        <form onSubmit={handleCreateCustomIntegration} className="admin-modal-form">
                            <div className="form-group">
                                <label>Provider / Gateway Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. PhonePe, SendGrid, PayPal, Twilio"
                                    value={newProviderName}
                                    onChange={(e) => setNewProviderName(e.target.value)}
                                    className="admin-form-input"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Environment</label>
                                <select
                                    value={newProviderEnv}
                                    onChange={(e) => setNewProviderEnv(e.target.value)}
                                    className="admin-form-input"
                                >
                                    <option value="sandbox">🧪 Sandbox / Test Mode</option>
                                    <option value="live">🚀 Live / Production Mode</option>
                                </select>
                            </div>

                            <div className="form-group">
                                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>Credential Field Keys & Values</span>
                                    <button 
                                        type="button" 
                                        onClick={() => setNewCreds([...newCreds, { key: '', value: '' }])}
                                        style={{ background: 'none', border: 'none', color: 'var(--primary-color)', fontWeight: 'bold', cursor: 'pointer' }}
                                    >
                                        + Add Field
                                    </button>
                                </label>
                                {newCreds.map((cred, idx) => (
                                    <div key={idx} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', alignItems: 'center' }}>
                                        <input
                                            type="text"
                                            placeholder="Key Name (e.g. apiKey)"
                                            value={cred.key}
                                            onChange={(e) => {
                                                const updated = [...newCreds];
                                                updated[idx].key = e.target.value;
                                                setNewCreds(updated);
                                            }}
                                            className="admin-form-input"
                                            style={{ flex: 1 }}
                                        />
                                        <input
                                            type="text"
                                            placeholder="Value (Secret / Key)"
                                            value={cred.value}
                                            onChange={(e) => {
                                                const updated = [...newCreds];
                                                updated[idx].value = e.target.value;
                                                setNewCreds(updated);
                                            }}
                                            className="admin-form-input"
                                            style={{ flex: 1 }}
                                        />
                                        <button 
                                            type="button"
                                            onClick={() => setNewCreds(newCreds.filter((_, i) => i !== idx))}
                                            style={{ 
                                                background: 'transparent', 
                                                border: '1px solid #e74c3c', 
                                                color: '#e74c3c', 
                                                borderRadius: '8px', 
                                                padding: '0.6rem', 
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center'
                                            }}
                                            title="Remove Field"
                                        >
                                            <MdDelete size={18} />
                                        </button>
                                    </div>
                                ))}
                            </div>

                            <div className="admin-modal-actions">
                                <button type="button" className="admin-sec-btn" onClick={() => setShowIntegrationModal(false)}>Cancel</button>
                                <button type="submit" className="admin-primary-btn">
                                    Create Integration
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDashboard;
