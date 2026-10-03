// frontend/src/pages/admin/AdminPlans.jsx
import React, { useState } from 'react';
import { MdCardMembership, MdEdit, MdDelete, MdAdd, MdCheckCircle, MdSave } from 'react-icons/md';

const AdminPlans = ({
    plans,
    savingPlan,
    onSavePlan,
    onDeletePlan,
    showToast
}) => {
    const [showModal, setShowModal] = useState(false);
    const [editingPlan, setEditingPlan] = useState(null);

    // Form fields
    const [planId, setPlanId] = useState('');
    const [planName, setPlanName] = useState('');
    const [planPrice, setPlanPrice] = useState('');
    const [billingCycle, setBillingCycle] = useState('monthly');
    const [isActive, setIsActive] = useState(true);
    const [features, setFeatures] = useState(['']);

    const handleOpenModal = (plan = null) => {
        if (plan) {
            setEditingPlan(plan);
            setPlanId(plan.plan_id);
            setPlanName(plan.name);
            setPlanPrice(plan.price);
            setBillingCycle(plan.billing_cycle || 'monthly');
            setIsActive(plan.is_active ?? true);
            setFeatures(plan.features?.length ? plan.features : ['']);
        } else {
            setEditingPlan(null);
            setPlanId('');
            setPlanName('');
            setPlanPrice('');
            setBillingCycle('monthly');
            setIsActive(true);
            setFeatures(['']);
        }
        setShowModal(true);
    };

    const handleCloseModal = () => {
        setShowModal(false);
        setEditingPlan(null);
    };

    const handleAddFeature = () => {
        setFeatures([...features, '']);
    };

    const handleFeatureChange = (index, value) => {
        const updated = [...features];
        updated[index] = value;
        setFeatures(updated);
    };

    const handleRemoveFeature = (index) => {
        const updated = features.filter((_, i) => i !== index);
        setFeatures(updated.length ? updated : ['']);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!planName.trim()) {
            showToast('Plan name is required', 'error');
            return;
        }

        const cleanFeatures = features.map(f => f.trim()).filter(Boolean);
        const generatedId = editingPlan ? planId : (planId.trim() || planName.trim().toLowerCase().replace(/\s+/g, '_'));

        await onSavePlan({
            plan_id: generatedId,
            name: planName.trim(),
            price: parseFloat(planPrice) || 0,
            billing_cycle: billingCycle,
            features: cleanFeatures,
            is_active: isActive
        });

        handleCloseModal();
    };

    return (
        <div className="tab-pane fade-in">
            <div className="tab-actions-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>User Membership Plans</h2>
                    <p style={{ margin: '0.2rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        Manage subscription tiers, pricing, and feature access options.
                    </p>
                </div>
                <button 
                    className="admin-primary-btn"
                    onClick={() => handleOpenModal(null)}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.25rem' }}
                >
                    <MdCardMembership size={20} />
                    <span>+ Add New Plan</span>
                </button>
            </div>

            <div className="admin-table-container">
                {plans.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
                        <MdCardMembership size={48} color="var(--text-muted)" style={{ marginBottom: '1rem' }} />
                        <h3 style={{ margin: '0 0 0.5rem 0' }}>No Plans Configured</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                            Click "+ Add New Plan" to create your first user subscription tier.
                        </p>
                        <button 
                            className="admin-primary-btn"
                            onClick={() => handleOpenModal(null)}
                            style={{ padding: '0.75rem 1.5rem' }}
                        >
                            + Add Plan
                        </button>
                    </div>
                ) : (
                    <table className="admin-custom-table">
                        <thead>
                            <tr>
                                <th>Plan Name & ID</th>
                                <th>Price</th>
                                <th>Billing Cycle</th>
                                <th>Key Features</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {plans.map(p => (
                                <tr key={p.plan_id}>
                                    <td>
                                        <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{p.name}</div>
                                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                            id: {p.plan_id}
                                        </span>
                                    </td>
                                    <td>
                                        <span style={{ fontWeight: 800, color: 'var(--primary-color)', fontSize: '1rem' }}>
                                            ₹{p.price.toLocaleString()}
                                        </span>
                                    </td>
                                    <td>
                                        <span className="role-badge user" style={{ textTransform: 'capitalize' }}>
                                            {p.billing_cycle}
                                        </span>
                                    </td>
                                    <td>
                                        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                            {p.features?.length || 0} Features configured
                                        </span>
                                    </td>
                                    <td>
                                        <span className={`role-badge ${p.is_active ? 'super_admin' : 'user'}`}>
                                            {p.is_active ? 'Active' : 'Inactive'}
                                        </span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <button 
                                                className="action-btn"
                                                onClick={() => handleOpenModal(p)}
                                                style={{ background: 'var(--primary-color)', color: 'white', display: 'flex', alignItems: 'center', gap: '4px', padding: '0.55rem 0.85rem' }}
                                            >
                                                <MdEdit size={16} />
                                                <span>Edit</span>
                                            </button>

                                            <button 
                                                className="action-btn demote-btn"
                                                onClick={() => onDeletePlan(p.plan_id)}
                                                title="Delete Plan"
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

            {/* Plan Edit / Create Modal */}
            {showModal && (
                <div className="admin-modal-overlay" onClick={handleCloseModal}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdCardMembership size={22} color="var(--primary-color)" />
                                {editingPlan ? `Edit '${editingPlan.name}' Plan` : 'Create New Subscription Plan'}
                            </h2>
                            <button className="close-modal-btn" onClick={handleCloseModal}>&times;</button>
                        </div>

                        <form onSubmit={handleSubmit} className="admin-modal-form">
                            <div className="form-group">
                                <label>Plan Display Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Pro Tier, Premium Member"
                                    value={planName}
                                    onChange={(e) => setPlanName(e.target.value)}
                                    className="admin-form-input"
                                    required
                                />
                            </div>

                            {!editingPlan && (
                                <div className="form-group">
                                    <label>Unique Plan Identifier (ID)</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. pro_tier (auto-generated if empty)"
                                        value={planId}
                                        onChange={(e) => setPlanId(e.target.value)}
                                        className="admin-form-input"
                                    />
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <div className="form-group">
                                    <label>Price (₹)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0 for Free"
                                        value={planPrice}
                                        onChange={(e) => setPlanPrice(e.target.value)}
                                        className="admin-form-input"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Billing Frequency</label>
                                    <select
                                        value={billingCycle}
                                        onChange={(e) => setBillingCycle(e.target.value)}
                                        className="admin-form-input"
                                    >
                                        <option value="monthly">Monthly</option>
                                        <option value="yearly">Yearly</option>
                                        <option value="lifetime">One-time / Lifetime</option>
                                    </select>
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Status</label>
                                <select
                                    value={isActive ? 'true' : 'false'}
                                    onChange={(e) => setIsActive(e.target.value === 'true')}
                                    className="admin-form-input"
                                >
                                    <option value="true">Active (Visible to users)</option>
                                    <option value="false">Inactive / Hidden</option>
                                </select>
                            </div>

                            <div className="form-group">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                    <label style={{ margin: 0 }}>Included Features List</label>
                                    <button 
                                        type="button" 
                                        onClick={handleAddFeature}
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
                                        <span>Add Feature</span>
                                    </button>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {features.map((feat, idx) => (
                                        <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                            <input 
                                                type="text" 
                                                placeholder={`Feature #${idx + 1} (e.g. Unlimited AI Chat)`}
                                                value={feat}
                                                onChange={(e) => handleFeatureChange(idx, e.target.value)}
                                                className="admin-form-input"
                                                style={{ fontSize: '0.88rem', padding: '0.6rem' }}
                                            />
                                            <button 
                                                type="button"
                                                onClick={() => handleRemoveFeature(idx)}
                                                style={{ 
                                                    background: 'transparent', 
                                                    border: '1px solid #e74c3c', 
                                                    color: '#e74c3c', 
                                                    borderRadius: '8px', 
                                                    padding: '0.6rem', 
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    alignItems: 'center'
                                                }}
                                            >
                                                <MdDelete size={18} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="admin-modal-actions">
                                <button type="button" className="admin-sec-btn" onClick={handleCloseModal}>Cancel</button>
                                <button 
                                    type="submit" 
                                    className="admin-primary-btn"
                                    disabled={savingPlan}
                                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                >
                                    <MdSave size={18} />
                                    <span>{savingPlan ? 'Saving...' : 'Save Plan'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminPlans;
