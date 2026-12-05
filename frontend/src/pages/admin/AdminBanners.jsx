// frontend/src/pages/admin/AdminBanners.jsx
import React, { useEffect, useState } from 'react';
import {
    MdViewCarousel,
    MdEdit,
    MdDelete,
    MdCloudUpload,
    MdSave,
    MdToggleOn,
    MdToggleOff,
    MdDevices,
    MdWeb,
    MdPhoneIphone,
    MdLink,
    MdCheckCircle,
    MdWarningAmber,
    MdSearch
} from 'react-icons/md';
import { optimizeBannerImage } from '../../utils/imageOptimizer';
import { presignBannerUpload, uploadFileDirectToS3 } from '../../apis/adminApi';

const PLATFORM_LABELS = {
    both: { label: 'Mobile & Web', icon: MdDevices, bg: 'rgba(16, 185, 129, 0.12)', color: '#10b981' },
    web: { label: 'Web Only', icon: MdWeb, bg: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6' },
    mobile: { label: 'Mobile Only', icon: MdPhoneIphone, bg: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6' },
};

const formatBytes = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const AdminBanners = ({
    banners,
    storageStatus,
    savingBanner,
    onSaveBanner,
    onToggleBanner,
    onDeleteBanner,
    platformFilter,
    onPlatformFilterChange,
    searchQuery,
    onSearchQueryChange,
    showToast
}) => {
    const [showModal, setShowModal] = useState(false);
    const [editingBanner, setEditingBanner] = useState(null);

    // Form state
    const [title, setTitle] = useState('');
    const [subtitle, setSubtitle] = useState('');
    const [platform, setPlatform] = useState('both');
    const [placement, setPlacement] = useState('dashboard');
    const [actionType, setActionType] = useState('none');
    const [actionValue, setActionValue] = useState('');
    const [displayOrder, setDisplayOrder] = useState(0);
    const [isActive, setIsActive] = useState(true);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    // Option B direct upload state
    const [optimizedAsset, setOptimizedAsset] = useState(null);
    const [previewUrl, setPreviewUrl] = useState('');
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUploadingToS3, setIsUploadingToS3] = useState(false);

    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const handleOpenModal = (banner = null) => {
        if (previewUrl && previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(previewUrl);
        }
        setUploadProgress(0);
        setIsUploadingToS3(false);
        setOptimizedAsset(null);

        if (banner) {
            setEditingBanner(banner);
            setTitle(banner.title || '');
            setSubtitle(banner.subtitle || '');
            setPlatform(banner.platform || 'both');
            setPlacement(banner.placement || 'dashboard');
            setActionType(banner.action_type || 'none');
            setActionValue(banner.action_value || '');
            setDisplayOrder(banner.display_order ?? 0);
            setIsActive(banner.is_active ?? true);
            setStartDate(banner.start_date ? banner.start_date.slice(0, 10) : '');
            setEndDate(banner.end_date ? banner.end_date.slice(0, 10) : '');
            setPreviewUrl(banner.image_url || '');
        } else {
            setEditingBanner(null);
            setTitle('');
            setSubtitle('');
            setPlatform('both');
            setPlacement('dashboard');
            setActionType('none');
            setActionValue('');
            setDisplayOrder(0);
            setIsActive(true);
            setStartDate('');
            setEndDate('');
            setPreviewUrl('');
        }
        setShowModal(true);
    };

    const handleCloseModal = () => {
        if (isUploadingToS3 || savingBanner) return;
        setShowModal(false);
        setEditingBanner(null);
        if (previewUrl && previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(previewUrl);
        }
        setPreviewUrl('');
        setOptimizedAsset(null);
        setUploadProgress(0);
    };

    const handleFileSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            const optimized = await optimizeBannerImage(file, {
                maxWidth: 1920,
                maxHeight: 1080,
                quality: 0.86,
            });
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
            setOptimizedAsset(optimized);
            setPreviewUrl(URL.createObjectURL(optimized.file));
            setUploadProgress(0);
        } catch (err) {
            showToast(err.message || 'Invalid image file', 'error');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim()) {
            showToast('Banner title is required', 'error');
            return;
        }
        if (actionType === 'internal_route' && (!actionValue.trim().startsWith('/') || actionValue.trim().startsWith('//'))) {
            showToast("Internal route must start with a single '/' (e.g. /plans)", 'error');
            return;
        }
        if (actionType === 'external_url' && !/^https?:\/\//i.test(actionValue.trim())) {
            showToast('External URL must begin with https:// or http://', 'error');
            return;
        }
        if (!editingBanner && !optimizedAsset) {
            showToast('Please select a banner image to upload directly to S3', 'error');
            return;
        }

        let s3Key = editingBanner?.s3_key || null;
        let width = editingBanner?.width || null;
        let height = editingBanner?.height || null;

        try {
            // Option B Step 1 & 2: Presign + Direct PUT to S3
            if (optimizedAsset) {
                setIsUploadingToS3(true);
                setUploadProgress(5);

                const presignRes = await presignBannerUpload({
                    filename: optimizedAsset.file.name,
                    content_type: optimizedAsset.file.type,
                    file_size_bytes: optimizedAsset.file.size,
                });

                if (!presignRes.success || !presignRes.data?.upload_url) {
                    throw new Error(presignRes.message || 'Failed to generate S3 presigned upload URL');
                }

                const { upload_url, s3_key, required_headers } = presignRes.data;
                await uploadFileDirectToS3(
                    upload_url,
                    optimizedAsset.file,
                    required_headers,
                    (pct) => setUploadProgress(pct)
                );

                s3Key = s3_key;
                width = optimizedAsset.width;
                height = optimizedAsset.height;
                setIsUploadingToS3(false);
            }

            // Option B Step 3: Verify via HeadObject & commit metadata to FastAPI/MongoDB
            const payload = {
                title: title.trim(),
                subtitle: subtitle.trim() || null,
                s3_key: s3Key,
                width,
                height,
                platform,
                placement,
                action_type: actionType,
                action_value: actionType === 'none' ? null : actionValue.trim(),
                display_order: parseInt(displayOrder, 10) || 0,
                is_active: isActive,
                start_date: startDate || null,
                end_date: endDate || null,
            };

            const ok = await onSaveBanner(editingBanner?.id || null, payload);
            if (ok) {
                setShowModal(false);
                setEditingBanner(null);
                setOptimizedAsset(null);
                setUploadProgress(0);
            }
        } catch (err) {
            setIsUploadingToS3(false);
            const msg = err.response?.data?.message || err.message || 'Direct S3 upload failed';
            showToast(msg, 'error');
        }
    };

    const busy = isUploadingToS3 || savingBanner;

    return (
        <div className="tab-pane fade-in">
            <div className="tab-actions-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>Promotional Banners (Mobile & Web)</h2>
                    <p style={{ margin: '0.2rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        Direct-to-S3 Presigned Uploads · Private Bucket + IAM Role Architecture.
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative' }}>
                        <MdSearch size={18} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                        <input
                            type="text"
                            placeholder="Search banners..."
                            value={searchQuery}
                            onChange={(e) => onSearchQueryChange(e.target.value)}
                            className="admin-form-input"
                            style={{ paddingLeft: '2.1rem', width: '190px' }}
                        />
                    </div>

                    <select
                        value={platformFilter}
                        onChange={(e) => onPlatformFilterChange(e.target.value)}
                        className="admin-form-input"
                        style={{ width: 'auto', padding: '0.65rem 1rem' }}
                    >
                        <option value="">All Platforms</option>
                        <option value="both">Mobile & Web</option>
                        <option value="web">Web Only</option>
                        <option value="mobile">Mobile Only</option>
                    </select>

                    <button
                        className="admin-primary-btn"
                        onClick={() => handleOpenModal(null)}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.25rem', width: 'auto' }}
                    >
                        <MdViewCarousel size={20} />
                        <span>+ Add New Banner</span>
                    </button>
                </div>
            </div>

            {/* S3 Storage Health Diagnostic Strip */}
            {storageStatus && (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        padding: '0.75rem 1rem',
                        marginBottom: '1.25rem',
                        borderRadius: '12px',
                        border: `1px solid ${storageStatus.reachable ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.4)'}`,
                        background: storageStatus.reachable ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.08)',
                        fontSize: '0.84rem'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                        {storageStatus.reachable ? (
                            <MdCheckCircle size={18} color="#10b981" />
                        ) : (
                            <MdWarningAmber size={18} color="#f59e0b" />
                        )}
                        <span>
                            {storageStatus.reachable
                                ? `S3 Connected: ${storageStatus.bucket} (${storageStatus.region})`
                                : storageStatus.message}
                        </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '0.76rem' }}>
                        <span>Mode: {storageStatus.access_mode}</span>
                        <span>·</span>
                        <span>Auth: {storageStatus.auth_mode}</span>
                        <span>·</span>
                        <span>Upload: Option B Presigned PUT</span>
                    </div>
                </div>
            )}

            <div className="admin-table-container">
                {banners.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
                        <MdViewCarousel size={48} color="var(--text-muted)" style={{ marginBottom: '1rem' }} />
                        <h3 style={{ margin: '0 0 0.5rem 0' }}>No Banners Found</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                            Optimize and upload a banner directly to private AWS S3 storage for Mobile and Web.
                        </p>
                        <button
                            className="admin-primary-btn"
                            onClick={() => handleOpenModal(null)}
                            style={{ padding: '0.75rem 1.5rem', width: 'auto' }}
                        >
                            + Upload First Banner
                        </button>
                    </div>
                ) : (
                    <table className="admin-custom-table">
                        <thead>
                            <tr>
                                <th>Preview</th>
                                <th>Banner & S3 Asset</th>
                                <th>Platform & Placement</th>
                                <th>Order</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {banners.map((b) => {
                                const pMeta = PLATFORM_LABELS[b.platform] || PLATFORM_LABELS.both;
                                const PlatformIcon = pMeta.icon;
                                return (
                                    <tr key={b.id}>
                                        <td style={{ width: '160px' }}>
                                            <img
                                                src={b.image_url}
                                                alt={b.title}
                                                style={{
                                                    width: '140px',
                                                    height: '64px',
                                                    objectFit: 'cover',
                                                    borderRadius: '10px',
                                                    border: '1px solid var(--border-color)',
                                                    background: '#0f172a'
                                                }}
                                            />
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{b.title}</div>
                                            {b.subtitle && (
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                                    {b.subtitle}
                                                </div>
                                            )}
                                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '4px', fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                                {b.width && b.height && <span>{b.width}×{b.height}</span>}
                                                {b.file_size_bytes && <span>· {formatBytes(b.file_size_bytes)}</span>}
                                                {b.s3_key && <span>· {b.s3_key}</span>}
                                            </div>
                                            {b.action_type !== 'none' && b.action_value && (
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', color: 'var(--primary-color)', marginTop: '4px', fontFamily: 'monospace' }}>
                                                    <MdLink size={14} />
                                                    <span>{b.action_value}</span>
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <span
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    padding: '4px 10px',
                                                    borderRadius: '999px',
                                                    fontSize: '0.78rem',
                                                    fontWeight: 700,
                                                    background: pMeta.bg,
                                                    color: pMeta.color
                                                }}
                                            >
                                                <PlatformIcon size={14} />
                                                {pMeta.label}
                                            </span>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', textTransform: 'capitalize' }}>
                                                Placement: {b.placement}
                                            </div>
                                        </td>
                                        <td>
                                            <span style={{ fontWeight: 700 }}>{b.display_order}</span>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                onClick={() => onToggleBanner(b.id)}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    color: b.is_active ? '#10b981' : 'var(--text-muted)',
                                                    fontWeight: 700,
                                                    fontSize: '0.85rem'
                                                }}
                                                title="Toggle Active Status"
                                            >
                                                {b.is_active ? <MdToggleOn size={26} /> : <MdToggleOff size={26} />}
                                                <span>{b.is_active ? 'Active' : 'Inactive'}</span>
                                            </button>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <button
                                                    className="action-btn"
                                                    onClick={() => handleOpenModal(b)}
                                                    style={{ background: 'var(--primary-color)', color: 'white', display: 'flex', alignItems: 'center', gap: '4px', padding: '0.55rem 0.85rem' }}
                                                >
                                                    <MdEdit size={16} />
                                                    <span>Edit</span>
                                                </button>
                                                <button
                                                    className="action-btn demote-btn"
                                                    onClick={() => onDeleteBanner(b)}
                                                    title="Delete Banner & S3 Object"
                                                    style={{ display: 'flex', alignItems: 'center', padding: '0.55rem' }}
                                                >
                                                    <MdDelete size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Create / Edit Banner Modal */}
            {showModal && (
                <div className="admin-modal-overlay" onClick={handleCloseModal}>
                    <div className="admin-modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '620px', maxHeight: '90vh', overflowY: 'auto' }}>
                        <div className="admin-modal-header">
                            <h2>
                                <MdViewCarousel size={22} color="var(--primary-color)" />
                                {editingBanner ? `Edit Banner: ${editingBanner.title}` : 'Direct S3 Banner Upload (Option B)'}
                            </h2>
                            <button className="close-modal-btn" onClick={handleCloseModal} disabled={busy}>&times;</button>
                        </div>

                        <form onSubmit={handleSubmit} className="admin-modal-form">
                            {/* Image Optimization & Direct S3 Upload */}
                            <div className="form-group">
                                <label>Banner Image (Auto-optimized WebP · Direct Presigned PUT to S3) *</label>
                                <div className="file-upload-dropzone" style={{ padding: '1.25rem' }}>
                                    {previewUrl ? (
                                        <img
                                            src={previewUrl}
                                            alt="Banner Preview"
                                            style={{
                                                width: '100%',
                                                maxHeight: '170px',
                                                objectFit: 'cover',
                                                borderRadius: '12px',
                                                border: '1px solid var(--border-color)'
                                            }}
                                        />
                                    ) : (
                                        <MdCloudUpload size={36} color="var(--primary-color)" />
                                    )}

                                    {optimizedAsset ? (
                                        <p style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 700, marginTop: '0.35rem' }}>
                                            Ready: {optimizedAsset.width}×{optimizedAsset.height}px · {formatBytes(optimizedAsset.optimizedSize)}
                                            {optimizedAsset.optimizedSize < optimizedAsset.originalSize
                                                ? ` (saved ${formatBytes(optimizedAsset.originalSize - optimizedAsset.optimizedSize)})`
                                                : ''}
                                        </p>
                                    ) : (
                                        <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                                            Recommended: 1200×400px · JPG, PNG, WEBP, GIF, AVIF up to 5 MB
                                        </p>
                                    )}

                                    {isUploadingToS3 && (
                                        <div style={{ width: '100%', marginTop: '0.5rem' }}>
                                            <div style={{ height: '6px', background: 'var(--border-color)', borderRadius: '999px', overflow: 'hidden' }}>
                                                <div style={{ width: `${uploadProgress}%`, height: '100%', background: '#10b981', transition: 'width 0.15s ease' }} />
                                            </div>
                                            <div style={{ fontSize: '0.75rem', marginTop: '4px', color: 'var(--text-muted)' }}>
                                                Uploading directly to Amazon S3: {uploadProgress}%
                                            </div>
                                        </div>
                                    )}

                                    <label className="admin-upload-btn" style={{ padding: '0.55rem 1.25rem', fontSize: '0.85rem' }}>
                                        <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                                            onChange={handleFileSelect}
                                            disabled={busy}
                                            style={{ display: 'none' }}
                                        />
                                        {previewUrl ? 'Replace Image' : 'Choose Banner Image'}
                                    </label>
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Banner Title *</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Upgrade to Pro & Unlock AI Insights"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="admin-form-input"
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label>Subtitle / Short Caption</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Flat 30% off on annual subscription"
                                    value={subtitle}
                                    onChange={(e) => setSubtitle(e.target.value)}
                                    className="admin-form-input"
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <div className="form-group">
                                    <label>Target Platform</label>
                                    <select
                                        value={platform}
                                        onChange={(e) => setPlatform(e.target.value)}
                                        className="admin-form-input"
                                    >
                                        <option value="both">Mobile & Web</option>
                                        <option value="web">Web Only</option>
                                        <option value="mobile">Mobile Only</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label>Placement Slot</label>
                                    <select
                                        value={placement}
                                        onChange={(e) => setPlacement(e.target.value)}
                                        className="admin-form-input"
                                    >
                                        <option value="dashboard">Main Dashboard</option>
                                        <option value="plans">Pricing & Plans</option>
                                        <option value="home_top">Home Top Hero</option>
                                        <option value="ai_chat">AI Chat Banner</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <div className="form-group">
                                    <label>Click Action Type</label>
                                    <select
                                        value={actionType}
                                        onChange={(e) => setActionType(e.target.value)}
                                        className="admin-form-input"
                                    >
                                        <option value="none">No Click Action</option>
                                        <option value="internal_route">Internal App Route</option>
                                        <option value="external_url">External URL</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label>Action Target {actionType === 'none' ? '(Disabled)' : ''}</label>
                                    <input
                                        type="text"
                                        placeholder={actionType === 'external_url' ? 'https://...' : '/plans or /ai-chat'}
                                        value={actionValue}
                                        onChange={(e) => setActionValue(e.target.value)}
                                        disabled={actionType === 'none'}
                                        className="admin-form-input"
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                                <div className="form-group">
                                    <label>Display Order</label>
                                    <input
                                        type="number"
                                        value={displayOrder}
                                        onChange={(e) => setDisplayOrder(e.target.value)}
                                        className="admin-form-input"
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Start Date (Optional)</label>
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="admin-form-input"
                                    />
                                </div>

                                <div className="form-group">
                                    <label>End Date (Optional)</label>
                                    <input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className="admin-form-input"
                                    />
                                </div>
                            </div>

                            <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.6rem' }}>
                                <input
                                    id="banner-active-toggle"
                                    type="checkbox"
                                    checked={isActive}
                                    onChange={(e) => setIsActive(e.target.checked)}
                                />
                                <label htmlFor="banner-active-toggle" style={{ margin: 0, cursor: 'pointer' }}>
                                    Active (visible immediately on selected platforms)
                                </label>
                            </div>

                            <div className="admin-modal-actions">
                                <button type="button" className="admin-sec-btn" onClick={handleCloseModal} disabled={busy}>
                                    Cancel
                                </button>
                                <button type="submit" className="admin-primary-btn" disabled={busy} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: 'auto' }}>
                                    <MdSave size={18} />
                                    <span>
                                        {isUploadingToS3
                                            ? `Uploading to S3 (${uploadProgress}%)...`
                                            : savingBanner
                                            ? 'Verifying & Saving...'
                                            : editingBanner
                                            ? 'Save Changes'
                                            : 'Upload to S3 & Publish'}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminBanners;
