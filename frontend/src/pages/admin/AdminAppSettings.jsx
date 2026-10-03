// frontend/src/pages/admin/AdminAppSettings.jsx
import React from 'react';
import { MdCloudUpload } from 'react-icons/md';

const AdminAppSettings = ({
    apkUrlInput,
    setApkUrlInput,
    savingApkUrl,
    uploadingApk,
    onSaveApkUrl,
    onFileChange
}) => {
    return (
        <div className="tab-pane fade-in">
            <div className="admin-panel-card">
                <div className="panel-card-header">
                    <h3><MdCloudUpload size={22} color="var(--primary-color)" /> Mobile App (.APK) Release Management</h3>
                    <p className="panel-sub-text">Deploy updated Android builds directly to all app users.</p>
                </div>

                <div className="apk-settings-box">
                    <div className="setting-field-group">
                        <label className="field-label">Current EAS / External APK Build URL</label>
                        <div className="input-with-button">
                            <input
                                type="text"
                                placeholder="https://expo.dev/artifacts/eas/..."
                                value={apkUrlInput}
                                onChange={(e) => setApkUrlInput(e.target.value)}
                                className="admin-form-input"
                            />
                            <button 
                                className="admin-primary-btn" 
                                onClick={onSaveApkUrl} 
                                disabled={savingApkUrl}
                            >
                                {savingApkUrl ? 'Saving...' : 'Update URL'}
                            </button>
                        </div>
                    </div>

                    <div className="divider-line"><span>OR UPLOAD DIRECT FILE</span></div>

                    <div className="file-upload-dropzone">
                        <MdCloudUpload size={40} color="var(--primary-color)" />
                        <h4>Upload Direct .APK File to Server</h4>
                        <p>File will be automatically hosted on the static server endpoint.</p>

                        <label className="admin-upload-btn">
                            <input
                                type="file"
                                accept=".apk"
                                onChange={onFileChange}
                                style={{ display: 'none' }}
                                disabled={uploadingApk}
                            />
                            {uploadingApk ? 'Uploading file...' : 'Choose .APK File'}
                        </label>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminAppSettings;
