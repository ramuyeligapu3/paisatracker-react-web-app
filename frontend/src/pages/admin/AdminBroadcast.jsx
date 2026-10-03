// frontend/src/pages/admin/AdminBroadcast.jsx
import React from 'react';
import { MdCampaign } from 'react-icons/md';

const AdminBroadcast = ({
    users,
    selectedUser,
    setSelectedUser,
    notificationTitle,
    setNotificationTitle,
    notificationBody,
    setNotificationBody,
    sending,
    onSendPush
}) => {
    return (
        <div className="tab-pane fade-in">
            <div className="admin-panel-card">
                <div className="panel-card-header">
                    <h3><MdCampaign size={24} color="var(--primary-color)" /> Broadcast System-Wide Notification</h3>
                    <p className="panel-sub-text">Dispatch push alerts to all active users simultaneously.</p>
                </div>

                <form onSubmit={onSendPush} className="broadcast-form">
                    <div className="form-group">
                        <label>Recipient Target</label>
                        <select
                            value={selectedUser?.id || 'all'}
                            onChange={(e) => {
                                const val = e.target.value;
                                if (val === 'all') {
                                    setSelectedUser({ id: 'all', email: 'All Users (Broadcast)' });
                                } else {
                                    const foundUser = users.find(u => u.id === val);
                                    if (foundUser) {
                                        setSelectedUser({ id: foundUser.id, email: foundUser.email });
                                    }
                                }
                            }}
                            className="admin-form-input"
                        >
                            <option value="all">📢 All Users (Global Broadcast)</option>
                            {users.map(u => (
                                <option key={u.id} value={u.id}>
                                    👤 {u.email} {u.displayName ? `(${u.displayName})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label>Alert Title</label>
                        <input
                            type="text"
                            placeholder="e.g. System Maintenance Notice"
                            value={notificationTitle}
                            onChange={(e) => setNotificationTitle(e.target.value)}
                            className="admin-form-input"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Message Content</label>
                        <textarea
                            placeholder="Write broadcast message details..."
                            value={notificationBody}
                            onChange={(e) => setNotificationBody(e.target.value)}
                            rows="5"
                            className="admin-form-input"
                            required
                        />
                    </div>

                    <button type="submit" className="admin-primary-btn large" disabled={sending}>
                        <MdCampaign size={20} />
                        <span>{sending ? 'Dispatching...' : 'Send Push Alert'}</span>
                    </button>
                </form>
            </div>
        </div>
    );
};

export default AdminBroadcast;
