import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View, Text, StyleSheet, SectionList, ScrollView,
    TouchableOpacity, ActivityIndicator, Alert, RefreshControl, Platform,
    DeviceEventEmitter
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { GestureHandlerRootView, Swipeable, TouchableOpacity as GHTO } from 'react-native-gesture-handler';
import api from '../api/api';

// Dynamic notification icon & color mapping based on keywords and type
const getNotificationMeta = (item) => {
    const type = item.type;
    const titleLower = item.title?.toLowerCase() || '';

    // Check title/body keywords first for specific icons matching the screenshot
    if (titleLower.includes('income') || titleLower.includes('credited') || titleLower.includes('received')) {
        return { icon: 'wallet-outline', color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' }; // Brand Teal
    }
    if (titleLower.includes('expense') || titleLower.includes('spent') || titleLower.includes('logged') || titleLower.includes('debited')) {
        return { icon: 'shopping-outline', color: '#E88D67', bg: 'rgba(232, 141, 103, 0.08)' }; // Coral
    }
    if (titleLower.includes('budget') || titleLower.includes('limit')) {
        return { icon: 'alert-triangle-outline', color: '#E27D60', bg: 'rgba(226, 125, 96, 0.08)' }; // Soft Red
    }
    if (titleLower.includes('insight') || titleLower.includes('ai')) {
        return { icon: 'lightbulb-on-outline', color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' }; // Teal
    }
    if (titleLower.includes('goal') || titleLower.includes('milestone')) {
        return { icon: 'trophy-outline', color: '#F3C969', bg: 'rgba(243, 201, 105, 0.08)' }; // Yellow/Gold
    }
    if (titleLower.includes('login') || titleLower.includes('device') || titleLower.includes('security') || titleLower.includes('sign-in')) {
        return { icon: 'shield-check-outline', color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' }; // Blue
    }
    if (titleLower.includes('report') || titleLower.includes('weekly')) {
        return { icon: 'chart-bar', color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' }; // Blue
    }
    if (titleLower.includes('subscription') || titleLower.includes('renew') || titleLower.includes('reminder') || titleLower.includes('netflix')) {
        return { icon: 'bell-ring-outline', color: '#FF8A33', bg: 'rgba(255, 138, 51, 0.08)' }; // Orange
    }

    // Default fallbacks based on type
    switch (type) {
        case 'transaction':
            return { icon: 'swap-horizontal', color: '#2ABB8C', bg: 'rgba(42, 187, 140, 0.08)' };
        case 'budget':
            return { icon: 'alert-decagram-outline', color: '#FF8A33', bg: 'rgba(255, 138, 51, 0.08)' };
        case 'system':
            return { icon: 'cog-outline', color: '#3366FF', bg: 'rgba(51, 102, 255, 0.08)' };
        default:
            return { icon: 'bell-outline', color: '#A433FF', bg: 'rgba(164, 51, 255, 0.08)' };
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

// Dynamic text parsing logic to highlight currencies, percentages, and entities
const renderBodyText = (bodyText, styles) => {
    if (!bodyText) return null;

    // Regex to match currency values (e.g. +$1,000.00, -$299.00) and percentages (e.g. 90%, 22%)
    const regex = /([+-]?[$₹]\d+(?:,\d{3})*(?:\.\d{2})?|\d+%)/g;
    const parts = bodyText.split(regex);

    return (
        <Text style={styles.body}>
            {parts.map((part, idx) => {
                const isMatch = regex.test(part);
                if (isMatch) {
                    const isPositive = part.includes('+') || part.toLowerCase().includes('credited');
                    const isWarning = part.includes('-') || part.toLowerCase().includes('limit') || part.toLowerCase().includes('reached') || part.includes('90%');
                    
                    return (
                        <Text 
                            key={idx} 
                            style={isPositive ? styles.bodyHighlightPositive : (isWarning ? styles.bodyHighlightWarning : styles.bodyHighlightPositive)}
                        >
                            {part}
                        </Text>
                    );
                }
                
                // Bold specific known entity names from the screenshot
                const namesRegex = /(Food & Dining|Upwork Escrow|Apple Store|Travel Fund|Netflix|iPhone 15 Pro|Mumbai, IN)/gi;
                if (namesRegex.test(part)) {
                    const subParts = part.split(namesRegex);
                    return (
                        <Text key={idx}>
                            {subParts.map((subPart, subIdx) => {
                                const isName = namesRegex.test(subPart);
                                return (
                                    <Text key={subIdx} style={isName ? styles.bodyBold : null}>
                                        {subPart}
                                    </Text>
                                );
                            })}
                        </Text>
                    );
                }

                return <Text key={idx}>{part}</Text>;
            })}
        </Text>
    );
};

// Dynamic section grouping by date/time
const getSectionData = (notifs) => {
    const today = [];
    const yesterday = [];
    const earlierThisWeek = [];
    const older = [];

    const now = new Date();
    // Midnight today
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    // Midnight yesterday
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    
    // Start of the week (7 days ago)
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 7);

    notifs.forEach(n => {
        const date = new Date(n.created_at);
        if (date >= startOfToday) {
            today.push(n);
        } else if (date >= startOfYesterday) {
            yesterday.push(n);
        } else if (date >= startOfWeek) {
            earlierThisWeek.push(n);
        } else {
            older.push(n);
        }
    });

    return [
        { title: 'TODAY', data: today },
        { title: 'YESTERDAY', data: yesterday },
        { title: 'EARLIER THIS WEEK', data: earlierThisWeek },
        { title: 'OLDER', data: older }
    ].filter(section => section.data.length > 0);
};

const FILTER_TYPES = ['All', 'Transactions', 'Budgets', 'Goals'];

const NotificationCenterScreen = ({ navigation }) => {
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);
    const [notifications, setNotifications] = useState([]);
    const [selectedFilter, setSelectedFilter] = useState('All');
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

    const handleActionPress = (id, screenName) => {
        handleMarkAsRead(id);
        if (screenName) {
            navigation.navigate(screenName);
        }
    };

    const renderCardButtons = (item) => {
        const titleLower = item.title?.toLowerCase() || '';

        if (titleLower.includes('budget') || titleLower.includes('limit')) {
            return (
                <View style={styles.actionButtonsContainer}>
                    <GHTO 
                        style={styles.primaryActionButton}
                        onPress={() => handleActionPress(item.id, 'BudgetPlanning')}
                    >
                        <Text style={styles.primaryActionText}>Adjust Budget</Text>
                    </GHTO>
                    <GHTO 
                        style={styles.secondaryActionButton}
                        onPress={() => handleMarkAsRead(item.id)}
                    >
                        <Text style={styles.secondaryActionText}>Dismiss</Text>
                    </GHTO>
                </View>
            );
        }
        if (titleLower.includes('insight') || titleLower.includes('ai')) {
            return (
                <View style={styles.actionButtonsContainer}>
                    <GHTO 
                        style={styles.primaryActionButton}
                        onPress={() => handleActionPress(item.id, 'Insights')}
                    >
                        <Text style={styles.primaryActionText}>View Insight</Text>
                    </GHTO>
                </View>
            );
        }
        if (titleLower.includes('goal') || titleLower.includes('milestone')) {
            return (
                <View style={styles.actionButtonsContainer}>
                    <GHTO 
                        style={styles.primaryActionButton}
                        onPress={() => handleActionPress(item.id, 'Goals')}
                    >
                        <Text style={styles.primaryActionText}>View Goal</Text>
                    </GHTO>
                </View>
            );
        }
        if (titleLower.includes('login') || titleLower.includes('device') || titleLower.includes('security') || titleLower.includes('sign-in')) {
            return (
                <View style={styles.actionButtonsContainer}>
                    <GHTO 
                        style={styles.primaryActionButton}
                        onPress={() => {
                            Alert.alert("Success", "Sign-in approved.");
                            handleMarkAsRead(item.id);
                        }}
                    >
                        <Text style={styles.primaryActionText}>Yes, it's me</Text>
                    </GHTO>
                    <GHTO 
                        style={styles.secondaryActionButton}
                        onPress={() => {
                            Alert.alert("Blocked", "Access rejected. Admin notified.");
                            handleMarkAsRead(item.id);
                        }}
                    >
                        <Text style={styles.secondaryActionText}>Reject</Text>
                    </GHTO>
                </View>
            );
        }
        return null;
    };

    const renderBodyTextMemo = (bodyText) => renderBodyText(bodyText, styles);

    const unreadCount = notifications.filter(n => !n.is_read).length;

    // Filter logic
    const filteredNotifications = notifications.filter(n => {
        if (selectedFilter === 'All') return true;
        if (selectedFilter === 'Transactions') return n.type === 'transaction';
        if (selectedFilter === 'Budgets') return n.type === 'budget';
        if (selectedFilter === 'Goals') {
            const titleLower = n.title?.toLowerCase() || '';
            const bodyLower = n.body?.toLowerCase() || '';
            return n.type === 'goal' || titleLower.includes('goal') || bodyLower.includes('goal') || titleLower.includes('milestone');
        }
        return true;
    });

    const sections = getSectionData(filteredNotifications);

    const renderRightActions = (progress, dragX, itemId) => {
        return (
            <View style={styles.rightActionContainer}>
                <GHTO 
                    style={styles.deleteSwipeButton}
                    onPress={() => handleDelete(itemId)}
                    activeOpacity={0.8}
                >
                    <Feather name="trash-2" size={20} color="#FFFFFF" />
                    <Text style={styles.deleteSwipeText}>Delete</Text>
                </GHTO>
            </View>
        );
    };

    const renderItem = ({ item }) => {
        const meta = getNotificationMeta(item);
        
        return (
            <View style={styles.swipeContainer}>
                <Swipeable
                    renderRightActions={(progress, dragX) => renderRightActions(progress, dragX, item.id)}
                    friction={1.5}
                    rightThreshold={40}
                >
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
                        <View style={[styles.iconContainer, { backgroundColor: meta.bg }]}>
                            <MaterialCommunityIcons name={meta.icon} size={22} color={meta.color} />
                        </View>

                        <View style={styles.textContainer}>
                            <View style={styles.headerRow}>
                                <Text style={[styles.title, !item.is_read && styles.unreadTitle]} numberOfLines={1}>
                                    {item.title}
                                </Text>
                                {!item.is_read && <View style={[styles.unreadDot, { backgroundColor: meta.color }]} />}
                            </View>
                            
                            {renderBodyTextMemo(item.body)}

                            {renderCardButtons(item)}

                            <Text style={styles.timeText}>
                                {formatTimeAgo(item.created_at)}
                            </Text>
                        </View>
                    </TouchableOpacity>
                </Swipeable>
            </View>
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

                    <TouchableOpacity 
                        onPress={handleMarkAllAsRead} 
                        disabled={unreadCount === 0}
                        style={[
                            styles.markAllReadBtn, 
                            unreadCount === 0 && styles.markAllReadBtnDisabled
                        ]}
                        activeOpacity={0.7}
                    >
                        <MaterialCommunityIcons 
                            name="check-all" 
                            size={14} 
                            color={unreadCount === 0 ? '#94A3B8' : '#FFFFFF'} 
                            style={{ marginRight: 4 }} 
                        />
                        <Text style={[
                            styles.markAllReadText, 
                            unreadCount === 0 && styles.markAllReadTextDisabled
                        ]}>
                            Mark all read
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Filter Pills Scroll Row */}
                <View style={styles.pillsOuterContainer}>
                    <ScrollView 
                        horizontal 
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.pillsScrollContent}
                    >
                        {FILTER_TYPES.map(filter => {
                            const isActive = selectedFilter === filter;
                            return (
                                <TouchableOpacity
                                    key={filter}
                                    style={[styles.pill, isActive && styles.activePill]}
                                    onPress={() => setSelectedFilter(filter)}
                                    activeOpacity={0.8}
                                >
                                    {isActive && <View style={styles.activePillDot} />}
                                    <Text style={[styles.pillText, isActive && styles.activePillText]}>
                                        {filter}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                </View>

                {/* Swipe Helper Tip */}
                {!loading && filteredNotifications.length > 0 && (
                    <View style={styles.tipContainer}>
                        <Feather name="info" size={14} color="#64748B" />
                        <Text style={styles.tipText}>
                            Swipe left on any notification card to delete it
                        </Text>
                    </View>
                )}

                {loading ? (
                    <View style={styles.center}>
                        <ActivityIndicator size="large" color={COLORS.primary} />
                    </View>
                ) : (
                    <SectionList
                        sections={sections}
                        keyExtractor={(item) => item.id}
                        renderItem={renderItem}
                        renderSectionHeader={({ section: { title } }) => (
                            <Text style={styles.sectionHeader}>{title}</Text>
                        )}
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

const getStyles = () => StyleSheet.create({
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
    markAllReadText: {
        fontSize: 14,
        fontWeight: '700',
        color: COLORS.primary,
    },
    markAllReadTextDisabled: {
        color: COLORS.textMuted,
        opacity: 0.5,
    },
    pillsOuterContainer: {
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    pillsScrollContent: {
        paddingHorizontal: SPACING.md,
        paddingVertical: 12,
        gap: 8,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    activePill: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
    },
    pillText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    activePillText: {
        color: '#FFFFFF',
    },
    activePillDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#FFFFFF',
        marginRight: 6,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        paddingHorizontal: SPACING.md,
        paddingTop: SPACING.sm,
        paddingBottom: SPACING.xxl,
    },
    sectionHeader: {
        fontSize: 11,
        fontWeight: '800',
        color: COLORS.textMuted,
        paddingVertical: 12,
        paddingHorizontal: 4,
        letterSpacing: 1.2,
        textTransform: 'uppercase',
    },
    swipeContainer: {
        marginBottom: 12,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#E27D60',
    },
    rightActionContainer: {
        width: 80,
        backgroundColor: '#E27D60',
        justifyContent: 'center',
        alignItems: 'center',
    },
    deleteSwipeButton: {
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    deleteSwipeText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontWeight: '700',
        marginTop: 4,
    },
    card: {
        flexDirection: 'row',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 16,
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
        backgroundColor: COLORS.card,
        borderColor: COLORS.primary,
        shadowOpacity: 0.04,
        shadowRadius: 10,
        elevation: 2,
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
        marginBottom: 6,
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
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginLeft: 6,
    },
    body: {
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 18,
    },
    bodyHighlightPositive: {
        fontWeight: '700',
        color: '#2ABB8C',
    },
    bodyHighlightWarning: {
        fontWeight: '700',
        color: '#E27D60',
    },
    bodyBold: {
        fontWeight: '700',
        color: COLORS.text,
    },
    actionButtonsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        marginBottom: 4,
        gap: 8,
    },
    primaryActionButton: {
        backgroundColor: '#2ABB8C',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    primaryActionText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
    },
    secondaryActionButton: {
        backgroundColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    secondaryActionText: {
        color: COLORS.text,
        fontSize: 12,
        fontWeight: '600',
    },
    timeText: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '500',
        marginTop: 8,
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
    tipContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.card,
        paddingVertical: 8,
        paddingHorizontal: 16,
        marginHorizontal: 16,
        marginBottom: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        gap: 6,
    },
    tipText: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    markAllReadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2ABB8C',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#2ABB8C',
    },
    markAllReadBtnDisabled: {
        backgroundColor: COLORS.border,
        borderColor: COLORS.border,
    },
    markAllReadText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    markAllReadTextDisabled: {
        color: COLORS.textMuted,
    },
});
