// frontend/src/pages/admin/AdminIntegrations.jsx
import React, { useState } from 'react';
import { MdPayment, MdToggleOn, MdToggleOff, MdDelete, MdEdit, MdSave, MdExtension, MdAdd } from 'react-icons/md';

const AdminIntegrations = ({
    integrations,
    savingProvider,
    onUpdateState,
    onSaveIntegration,
    onDeleteIntegration,
    onOpenModal
}) => {
    const [editingProviderKey, setEditingProviderKey] = useState(null);
    const [editCredsList, setEditCredsList] = useState([]);

    const handleOpenEditModal = (providerKey) => {
        setEditingProviderKey(providerKey);
        const item = integrations[providerKey];
        const creds = item?.credentials || {};
        const list = Object.entries(creds).map(([k, v], idx) => ({
            id: `cred_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
            key: k,
            value: v
        }));
        if (list.length === 0) {
            list.push({
                id: `cred_${Date.now()}_0`,
                key: '',
                value: ''
            });
        }
        setEditCredsList(list);
    };

    const handleCloseEditModal = () => {
        setEditingProviderKey(null);
        setEditCredsList([]);
    };

    const handleUpdateCredKey = (id, newKey) => {
        setEditCredsList(prev => prev.map(c => c.id === id ? { ...c, key: newKey } : c));
    };

    const handleUpdateCredValue = (id, newValue) => {
        setEditCredsList(prev => prev.map(c => c.id === id ? { ...c, value: newValue } : c));
    };

    const handleAddCredField = () => {
        setEditCredsList(prev => [
            ...prev,
            { id: `cred_${Date.now()}_${prev.length}_${Math.random().toString(36).substring(2, 6)}`, key: '', value: '' }
        ]);
    };

    const handleRemoveCredField = (id) => {
        setEditCredsList(prev => prev.filter(c => c.id !== id));
    };

    const handleSaveCurrentIntegration = async () => {
        if (!editingProviderKey) return;
        const finalCreds = {};
        editCredsList.forEach(c => {
            const trimmedKey = c.key.trim();
            if (trimmedKey) {
                finalCreds[trimmedKey] = c.value;
            }
        });
        await onSaveIntegration(editingProviderKey, finalCreds);
        handleCloseEditModal();
    };

    const activeItem = editingProviderKey ? integrations[editingProviderKey] : null;

    return (
        <div className="tab-pane fade-in">
            <div className="tab-actions-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>Integration</h2>
                    <p style={{ margin: '0.2rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        Manage payment providers, SMS gateways, and AI API keys dynamically.
                    </p>
                </div>
                <button 
                    className="admin-primary-btn"
                    onClick={onOpenModal}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.25rem' }}
                >
                    <MdExtension size={20} />
                    <span>+ Add New Integration</span>
                </button>
            </div>

            <div className="admin-table-container">
                {Object.keys(integrations).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
                        <MdExtension size={48} color="var(--text-muted)" style={{ marginBottom: '1rem' }} />
                        <h3 style={{ margin: '0 0 0.5rem 0' }}>No Integrations Configured</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                            Click "+ Add New Integration" to add your payment gateway or third-party service.
                        </p>
                        <button 
                            className="admin-primary-btn"
                            onClick={onOpenModal}
                            style={{ padding: '0.75rem 1.5rem' }}
                        >
                            + Add Integration
                        </button>
                    </div>
                ) : (
                    <table className="admin-custom-table">
                        <thead>
                            <tr>
                                <th>Provider / Gateway</th>
                                <th>Environment</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {Object.entries(integrations).map(([providerKey, item]) => (
                                <tr key={providerKey}>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                            <div className={`provider-icon-badge ${providerKey}`} style={{ width: 38, height: 38, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <MdPayment size={20} />
                                            </div>
                                            <div>
                                                <div style={{ fontWeight: 700, textTransform: 'capitalize', fontSize: '0.95rem' }}>
                                                    {providerKey.replace('_', ' ')} Gateway
                                                </div>
                                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                                    {Object.keys(item.credentials || {}).length} credential keys configured
                                                </span>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span className={`role-badge ${item.environment === 'live' ? 'super_admin' : 'user'}`} style={{ textTransform: 'uppercase' }}>
                                            {item.environment || 'sandbox'}
                                        </span>
                                    </td>
                                    <td>
                                        <button 
                                            className={`toggle-switch-btn ${item.enabled ? 'active' : ''}`}
                                            onClick={() => onUpdateState(providerKey, 'enabled', !item.enabled)}
                                            style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                                        >
                                            {item.enabled ? <MdToggleOn size={34} color="var(--primary-color)" /> : <MdToggleOff size={34} color="var(--text-muted)" />}
                                        </button>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <button 
                                                className="action-btn"
                                                onClick={() => handleOpenEditModal(providerKey)}
                                                style={{ background: 'var(--primary-color)', color: 'white', display: 'flex', alignItems: 'center', gap: '6px', padding: '0.55rem 0.85rem' }}
                                                title="Edit Configuration"
                                            >
                                                <MdEdit size={16} />
                                                <span>Edit</span>
                                            </button>

                                            <button 
                                                className="action-btn demote-btn"
                                                onClick={() => onDeleteIntegration(providerKey)}
                                                title="Delete Integration"
                                                style={{ display: 'flex', alignItems: 'center', padding: '0.55rem' }}
                                            >
                                                <MdDelete size={18} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Edit Integration Modal */}
            {editingProviderKey && activeItem && (
                <div className="admin-modal-overlay" onClick={handleCloseEditModal}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdEdit size={22} color="var(--primary-color)" />
                                Edit {editingProviderKey.replace('_', ' ').toUpperCase()} Integration
                            </h2>
                            <button className="close-modal-btn" onClick={handleCloseEditModal}>&times;</button>
                        </div>
                        <div className="admin-modal-form">
                            <div className="form-group">
                                <label>Environment Mode</label>
                                <select 
                                    value={activeItem.environment || 'sandbox'} 
                                    onChange={(e) => onUpdateState(editingProviderKey, 'environment', e.target.value)}
                                    className="admin-form-input"
                                >
                                    <option value="sandbox">🧪 Test / Sandbox Mode</option>
                                    <option value="live">🚀 Live / Production Mode</option>
                                </select>
                            </div>

                            <div className="form-group">
                                <label>Integration Status</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.25rem' }}>
                                    <button 
                                        type="button"
                                        className={`toggle-switch-btn ${activeItem.enabled ? 'active' : ''}`}
                                        onClick={() => onUpdateState(editingProviderKey, 'enabled', !activeItem.enabled)}
                                        style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                                    >
                                        {activeItem.enabled ? <MdToggleOn size={38} color="var(--primary-color)" /> : <MdToggleOff size={38} color="var(--text-muted)" />}
                                    </button>
                                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                                        {activeItem.enabled ? 'Active / Enabled' : 'Disabled'}
                                    </span>
                                </div>
                            </div>

                            <div className="form-group">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                    <label style={{ margin: 0 }}>Credential Keys & Secret Values</label>
                                    <button 
                                        type="button" 
                                        onClick={handleAddCredField}
                                        style={{ 
                                            background: 'none', 
                                            border: 'none', 
                                            color: 'var(--primary-color)', 
                                            fontWeight: 'bold', 
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            fontSize: '0.85rem'
                                        }}
                                    >
                                        <MdAdd size={16} />
                                        <span>Add Field</span>
                                    </button>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    {editCredsList.map((credItem) => (
                                        <div key={credItem.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                            <input 
                                                type="text" 
                                                placeholder="Key Name (e.g. api_key, secret_key)"
                                                value={credItem.key}
                                                onChange={(e) => handleUpdateCredKey(credItem.id, e.target.value)}
                                                className="admin-form-input"
                                                style={{ flex: 1, fontSize: '0.88rem', padding: '0.6rem' }}
                                            />
                                            <input 
                                                type={credItem.key.toLowerCase().includes('secret') || credItem.key.toLowerCase().includes('key') || credItem.key.toLowerCase().includes('salt') ? 'password' : 'text'} 
                                                placeholder="Key Secret / Value"
                                                value={credItem.value || ''}
                                                onChange={(e) => handleUpdateCredValue(credItem.id, e.target.value)}
                                                className="admin-form-input"
                                                style={{ flex: 1.2, fontSize: '0.88rem', padding: '0.6rem' }}
                                            />
                                            <button 
                                                type="button"
                                                onClick={() => handleRemoveCredField(credItem.id)}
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
                            </div>

                            <div className="admin-modal-actions">
                                <button type="button" className="admin-sec-btn" onClick={handleCloseEditModal}>Cancel</button>
                                <button 
                                    type="button" 
                                    className="admin-primary-btn"
                                    onClick={handleSaveCurrentIntegration}
                                    disabled={savingProvider === editingProviderKey}
                                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                >
                                    <MdSave size={18} />
                                    <span>{savingProvider === editingProviderKey ? 'Saving...' : 'Save Changes'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminIntegrations;

