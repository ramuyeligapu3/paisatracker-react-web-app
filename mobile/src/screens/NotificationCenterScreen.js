import React, { useState, useEffect, useCallback } from 'react';
import {
    View, Text, StyleSheet, FlatList,
    TouchableOpacity, ActivityIndicator, Alert, RefreshControl, Platform,
    DeviceEventEmitter
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import api from '../api/api';

// ... (getNotificationMeta and formatTimeAgo functions here) ...
const getNotificationMeta = (type) => {
    switch (type) {
        case 'transaction':
            return { icon: 'swap-horizontal', color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' }; // Brand Teal
        case 'budget':
            return { icon: 'alert-decagram-outline', color: '#FF8A33', bg: 'rgba(255, 138, 51, 0.08)' }; // Orange/Gold
        case 'system':
            return { icon: 'cog-outline', color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' }; // Blue
        default:
            return { icon: 'bell-outline', color: '#A433FF', bg: 'rgba(164, 51, 255, 0.08)' }; // Purple
    }
};

const formatTimeAgo = (dateString) => {
    try {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays}d ago`;

        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch (e) {
        return '';
    }
};

const NotificationCenterScreen = ({ navigation }) => {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchNotifications = useCallback(async (showSkeleton = true) => {
        if (showSkeleton) setLoading(true);
        try {
            const res = await api.get('/api/notifications');
            if (res.data.success && res.data.data) {
                setNotifications(res.data.data);
            }
        } catch (err) {
            console.log('[Notification Fetch Error]:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchNotifications();

        const notifSubscription = DeviceEventEmitter.addListener('refresh_notifications', () => {
            fetchNotifications(false);
        });

        return () => {
            notifSubscription.remove();
        };
    }, [fetchNotifications]);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchNotifications(false);
    };

    const handleMarkAsRead = async (id) => {
        try {
            setNotifications(prev => 
                prev.map(n => n.id === id ? { ...n, is_read: true } : n)
            );
            await api.patch(`/api/notifications/${id}/read`);
            DeviceEventEmitter.emit('refresh_notifications');
        } catch (err) {
            console.log('[Mark Read Error]:', err.message);
            fetchNotifications(false);
        }
    };

    const handleMarkAllAsRead = async () => {
        const unreadItems = notifications.filter(n => !n.is_read);
        if (unreadItems.length === 0) return;

        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));

        try {
            await Promise.all(unreadItems.map(item => api.patch(`/api/notifications/${item.id}/read`)));
            DeviceEventEmitter.emit('refresh_notifications');
        } catch (err) {
            console.log('[Mark All Read Error]:', err.message);
            fetchNotifications(false);
        }
    };

    const handleDelete = async (id) => {
        try {
            setNotifications(prev => prev.filter(n => n.id !== id));
            await api.delete(`/api/notifications/${id}`);
            DeviceEventEmitter.emit('refresh_notifications');
        } catch (err) {
            console.log('[Delete Notification Error]:', err.message);
            fetchNotifications(false);
        }
    };

    const handleClearAll = () => {
        if (notifications.length === 0) return;

        Alert.alert(
            "Clear Inbox",
            "Are you sure you want to delete all notifications?",
            [
                { text: "Cancel", style: "cancel" },
                { 
                    text: "Clear All", 
                    style: "destructive",
                    onPress: async () => {
                        try {
                            setNotifications([]);
                            await api.delete('/api/notifications');
                            DeviceEventEmitter.emit('refresh_notifications');
                        } catch (err) {
                            console.log('[Clear All Error]:', err.message);
                            fetchNotifications(false);
                        }
                    }
                }
            ]
        );
    };

    const unreadCount = notifications.filter(n => !n.is_read).length;

    const renderItem = ({ item }) => {
        const meta = getNotificationMeta(item.type);
        
        return (
            <TouchableOpacity 
                activeOpacity={0.9}
                style={[
                    styles.card, 
                    !item.is_read && styles.unreadCard
                ]}
                onPress={() => {
                    if (!item.is_read) {
                        handleMarkAsRead(item.id);
                    }
                }}
            >
                {/* Subtle vertical colored highlight for unread items */}
                {!item.is_read && <View style={[styles.unreadBadgeIndicator, { backgroundColor: meta.color }]} />}

                <View style={[styles.iconContainer, { backgroundColor: meta.bg }]}>
                    <MaterialCommunityIcons name={meta.icon} size={22} color={meta.color} />
                </View>

                <View style={styles.textContainer}>
                    <View style={styles.headerRow}>
                        <Text style={[styles.title, !item.is_read && styles.unreadTitle]} numberOfLines={1}>
                            {item.title}
                        </Text>
                        <Text style={styles.timeText}>
                            {formatTimeAgo(item.created_at)}
                        </Text>
                    </View>
                    <Text style={styles.body}>
                        {item.body}
                    </Text>
                </View>

                <TouchableOpacity 
                    style={styles.deleteButton} 
                    onPress={() => handleDelete(item.id)}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Feather name="trash-2" size={14} color={COLORS.textMuted} />
                </TouchableOpacity>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                        <Ionicons name="chevron-back" size={24} color={COLORS.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Notifications</Text>
                </View>

                <View style={styles.headerActions}>
                    {unreadCount > 0 && (
                        <TouchableOpacity 
                            onPress={handleMarkAllAsRead} 
                            style={styles.markReadIconBtn}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Ionicons name="checkmark-done" size={20} color={COLORS.primary} />
                        </TouchableOpacity>
                    )}
                    
                    <TouchableOpacity 
                        onPress={handleClearAll} 
                        style={[
                            styles.clearBtn,
                            notifications.length === 0 && styles.clearBtnDisabled
                        ]} 
                        disabled={notifications.length === 0}
                    >
                        <Feather name="trash-2" size={15} color={notifications.length === 0 ? COLORS.textMuted : COLORS.danger} />
                    </TouchableOpacity>
                </View>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                </View>
            ) : (
                <FlatList
                    data={notifications}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={handleRefresh}
                            colors={[COLORS.primary]}
                            tintColor={COLORS.primary}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={styles.emptyCard}>
                                <View style={styles.emptyIconWrapper}>
                                    <View style={styles.emptyIconRingOuter}>
                                        <View style={styles.emptyIconRingInner}>
                                            <MaterialCommunityIcons name="bell-ring-outline" size={32} color={COLORS.primary} />
                                        </View>
                                    </View>
                                </View>
                                <View style={styles.emptyBadge}>
                                    <Text style={styles.emptyBadgeText}>Inbox Clear</Text>
                                </View>
                                <Text style={styles.emptyTitle}>All Caught Up!</Text>
                                <Text style={styles.emptySubtitle}>
                                    Your inbox is clean. We will notify you here when transactions, budget updates, or alerts require your attention.
                                </Text>
                            </View>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
};

export default NotificationCenterScreen;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: SPACING.md,
        paddingVertical: Platform.OS === 'ios' ? SPACING.xs : SPACING.md,
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backButton: {
        padding: 4,
        marginRight: 8,
        borderRadius: 12,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
        letterSpacing: -0.5,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    markReadIconBtn: {
        padding: 6,
        borderRadius: 10,
        backgroundColor: 'rgba(42, 187, 140, 0.06)',
    },
    clearBtn: {
        padding: 6,
        borderRadius: 10,
        backgroundColor: 'rgba(226, 125, 96, 0.06)',
    },
    clearBtnDisabled: {
        backgroundColor: COLORS.background,
        opacity: 0.5,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        paddingHorizontal: SPACING.md,
        paddingTop: SPACING.md,
        paddingBottom: SPACING.xxl,
        flexGrow: 1,
    },
    card: {
        flexDirection: 'row',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        alignItems: 'flex-start',
        borderWidth: 1,
        borderColor: COLORS.border,
        overflow: 'hidden',
        position: 'relative',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.02,
        shadowRadius: 8,
        elevation: 1,
    },
    unreadCard: {
        backgroundColor: '#FFFFFF',
        borderColor: COLORS.primary,
        shadowOpacity: 0.04,
        shadowRadius: 10,
        elevation: 2,
    },
    unreadBadgeIndicator: {
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        width: 4,
    },
    iconContainer: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    textContainer: {
        flex: 1,
        marginRight: 8,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
        gap: 6,
    },
    title: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.text,
        flex: 1,
    },
    unreadTitle: {
        fontWeight: '700',
        color: COLORS.text,
    },
    body: {
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 18,
    },
    timeText: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    deleteButton: {
        padding: 6,
        alignSelf: 'flex-start',
        marginLeft: 4,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: SPACING.lg,
        marginTop: 60,
    },
    emptyCard: {
        width: '100%',
        backgroundColor: COLORS.card,
        borderRadius: 24,
        paddingVertical: 32,
        paddingHorizontal: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#1E232C',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.02,
        shadowRadius: 16,
        elevation: 2,
    },
    emptyIconWrapper: {
        marginBottom: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyIconRingOuter: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: 'rgba(42, 187, 140, 0.04)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyIconRingInner: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: 'rgba(42, 187, 140, 0.08)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyBadge: {
        backgroundColor: 'rgba(42, 187, 140, 0.1)',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: BORDER_RADIUS.pill,
        marginBottom: 12,
    },
    emptyBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: COLORS.primary,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: COLORS.text,
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 13,
        color: COLORS.textMuted,
        textAlign: 'center',
        lineHeight: 20,
        paddingHorizontal: 10,
    },
});
