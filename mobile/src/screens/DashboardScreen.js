import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator, Dimensions, Image, Modal, DeviceEventEmitter, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING } from '../theme/theme';
import { Feather, MaterialIcons, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import CreativeLoader from '../components/CreativeLoader';
import DashboardSkeleton from '../components/DashboardSkeleton';
import * as SecureStore from 'expo-secure-store';
import { getGlobalSmsAlerts } from './SmsInboxScreen';

const { width } = Dimensions.get('window');

const getCategoryStyles = (category) => {
    const cat = category?.toLowerCase() || '';
    if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant')) {
        return { family: 'MaterialCommunityIcons', bg: '#FEF3C7', fg: '#F59E0B', icon: 'food-fork-drink' };
    }
    if (cat.includes('grocer')) {
        return { family: 'MaterialCommunityIcons', bg: '#ECFCCB', fg: '#84CC16', icon: 'cart-outline' };
    }
    if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
        return { family: 'MaterialCommunityIcons', bg: '#DBEAFE', fg: '#3B82F6', icon: 'home-city-outline' };
    }
    if (cat.includes('transport') || cat.includes('car')) {
        return { family: 'MaterialCommunityIcons', bg: '#EDE9FE', fg: '#8B5CF6', icon: 'car-outline' };
    }
    if (cat.includes('fuel') || cat.includes('gas')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFE4E6', fg: '#F43F5E', icon: 'gas-station' };
    }
    if (cat.includes('travel')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFEDD5', fg: '#F97316', icon: 'airplane' };
    }
    if (cat.includes('utilit') || cat.includes('bill')) {
        return { family: 'MaterialCommunityIcons', bg: '#E0F2FE', fg: '#0284C7', icon: 'receipt' };
    }
    if (cat.includes('entertain') || cat.includes('movie')) {
        return { family: 'MaterialCommunityIcons', bg: '#FCE7F3', fg: '#EC4899', icon: 'movie-outline' };
    }
    if (cat.includes('shop')) {
        return { family: 'MaterialCommunityIcons', bg: '#CCFBF1', fg: '#14B8A6', icon: 'shopping-outline' };
    }
    if (cat.includes('health') || cat.includes('medical')) {
        return { family: 'MaterialCommunityIcons', bg: '#D1FAE5', fg: '#10B981', icon: 'hospital-box-outline' };
    }
    if (cat.includes('educat')) {
        return { family: 'MaterialCommunityIcons', bg: '#FEF9C3', fg: '#EAB308', icon: 'school-outline' };
    }
    if (cat.includes('salary') || cat.includes('income')) {
        return { family: 'MaterialCommunityIcons', bg: '#E0E7FF', fg: '#6366F1', icon: 'cash-multiple' };
    }
    if (cat.includes('invest')) {
        return { family: 'MaterialCommunityIcons', bg: '#F3E8FF', fg: '#A855F7', icon: 'chart-line' };
    }
    return { family: 'MaterialCommunityIcons', bg: '#F3F4F6', fg: '#6B7280', icon: 'dots-horizontal' };
};

const formatCurrency = (amount) => {
    return Number(amount).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

const PROFILE_CACHE_KEY = 'cached_profile';

const DashboardScreen = ({ navigation }) => {
    const styles = getStyles();
    const { user } = useAuth();
    const [stats, setStats] = useState({ balance: 0, income: 0, expenses: 0 });
    const [transactions, setTransactions] = useState([]);
    const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
    const [loading, setLoading] = useState(true);       // true only on very first mount → shows skeleton
    const [isUpdating, setIsUpdating] = useState(false); // true on month/year changes → soft overlay
    const [refreshing, setRefreshing] = useState(false);
    const [profile, setProfile] = useState({});
    const [isBalanceVisible, setIsBalanceVisible] = useState(false);
    const isFirstLoad = useRef(true);

    const [smsAlerts, setSmsAlerts] = useState(getGlobalSmsAlerts());

    // Load cached profile immediately on mount so header never shows "?" / "Zen User"
    useEffect(() => {
        SecureStore.getItemAsync(PROFILE_CACHE_KEY).then(cached => {
            if (cached) {
                try { setProfile(JSON.parse(cached)); } catch (_) { }
            }
        });
    }, []);

    // Date Picker Modal State
    const [isDatePickerVisible, setDatePickerVisible] = useState(false);
    const [tempMonth, setTempMonth] = useState(new Date().getMonth() + 1);
    const [tempYear, setTempYear] = useState(new Date().getFullYear());

    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());

    const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const applyDateFilter = () => {
        setSelectedMonth(tempMonth);
        setSelectedYear(tempYear);
        setDatePickerVisible(false);
    };

    const openDatePicker = () => {
        setTempMonth(selectedMonth);
        setTempYear(selectedYear);
        setDatePickerVisible(true);
    };

    const fetchData = useCallback(async () => {
        try {
            if (isFirstLoad.current) {
                setLoading(true);       // Full skeleton only on first ever load
            } else {
                setIsUpdating(true);    // Soft overlay for month/year changes
            }

            const userId = await user;

            // Run API calls in parallel for better performance
            const [profileRes, statsRes, transRes, notificationsRes] = await Promise.all([
                api.get('/auth/me'),
                api.get(`/api/transactions/monthly_summary/${userId}`, {
                    params: { month: selectedMonth, year: selectedYear }
                }),
                api.get('/api/transactions', {
                    params: { user_id: userId, limit: 5 }
                }),
                api.get('/api/notifications/unread-count').catch(() => null)
            ]);

            // Handle Profile
            if (profileRes.data.success) {
                const profileData = profileRes.data.data || {};
                setProfile(profileData);
                // Cache profile so header shows real name instantly on next app open
                SecureStore.setItemAsync(PROFILE_CACHE_KEY, JSON.stringify(profileData)).catch(() => { });
            }

            // Handle Stats
            if (statsRes.data.success) {
                const data = statsRes.data.data;
                setStats({
                    balance: data.netBalance || 0,
                    income: data.totalIncome || 0,
                    expenses: data.totalExpenses || 0
                });
            }

            // Handle Transactions
            const transBody = transRes.data;
            if (transBody) {
                const data = transBody.data || transBody;
                setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
            }

            // Handle Notifications
            if (notificationsRes && notificationsRes.data && notificationsRes.data.success) {
                const count = notificationsRes.data.data.count || 0;
                setUnreadNotificationsCount(count);
            }
        } catch (err) {
            console.log('[Dashboard Fetch Error]:', err?.message);
        } finally {
            isFirstLoad.current = false;
            setLoading(false);
            setIsUpdating(false);
            setRefreshing(false);
        }
    }, [user, selectedMonth, selectedYear]);

    useEffect(() => {
        fetchData();

        // Listen for transaction updates (add, edit, delete)
        const subscription = DeviceEventEmitter.addListener('refresh_transactions', () => {
            fetchData();
        });

        // Listen for SMS alerts state changes globally
        const smsSubscription = DeviceEventEmitter.addListener('sms_alerts_changed', (updatedAlerts) => {
            setSmsAlerts(updatedAlerts || []);
        });

        // Listen for new push notifications to update unread badge dynamically
        const notifSubscription = DeviceEventEmitter.addListener('refresh_notifications', () => {
            fetchData();
        });

        // Listen for profile updates
        const profileSubscription = DeviceEventEmitter.addListener('refresh_profile', () => {
            fetchData();
        });

        return () => {
            subscription.remove();
            smsSubscription.remove();
            notifSubscription.remove();
            profileSubscription.remove();
        };
    }, [fetchData]);

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning,';
        if (hour < 17) return 'Good Afternoon,';
        return 'Good Evening,';
    };

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };



    const showComingSoon = (feature) => {
        Alert.alert(
            '🚀 Coming Soon!',
            `${feature} is under development. Stay tuned!`,
            [{ text: 'Got it!', style: 'default' }]
        );
    };

    const renderActionBtn = (icon, label, onPress) => (
        <TouchableOpacity style={styles.actionBtn} onPress={onPress}>
            <View style={styles.actionIconContainer}>
                <Feather name={icon} size={24} color={COLORS.text} />
            </View>
            <Text style={styles.actionLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            {/* Fixed Header */}
            <View style={[styles.header, { paddingHorizontal: SPACING.lg, marginTop: SPACING.md }]}>
                <TouchableOpacity
                    style={styles.userInfo}
                    onPress={() => navigation.navigate('Profile')}
                    activeOpacity={0.7}
                >
                    <View style={styles.avatarPlaceholder}>
                        {profile.display_name?.trim() || profile.email?.trim() ? (
                            <Text style={styles.avatarLetter}>
                                {(profile.display_name?.trim() || profile.email?.trim()).charAt(0).toUpperCase()}
                            </Text>
                        ) : (
                            <Feather name="user" size={22} color="#FFFFFF" />
                        )}
                    </View>
                    <View>
                        <Text style={styles.welcomeText}>{getGreeting()}</Text>
                        <Text style={styles.userName}>{profile.display_name || 'Zen User'}</Text>
                    </View>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                        style={styles.notificationBtn}
                        onPress={() => navigation.navigate('SmsInbox')}
                        activeOpacity={0.7}
                    >
                        <MaterialCommunityIcons name="message-alert-outline" size={22} color={COLORS.text} />
                        {smsAlerts.length > 0 && (
                            <View style={styles.smsInboxHeaderDot}>
                                <Text style={styles.smsInboxHeaderDotText}>{smsAlerts.length}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={styles.notificationBtn}
                        onPress={() => navigation.navigate('NotificationCenter')}
                        activeOpacity={0.7}
                    >
                        <Feather name="bell" size={20} color={COLORS.text} />
                        {unreadNotificationsCount > 0 && (
                            <View style={styles.smsInboxHeaderDot}>
                                <Text style={styles.smsInboxHeaderDotText}>{unreadNotificationsCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                contentContainerStyle={[styles.scrollContent, loading && { flex: 1, justifyContent: 'center' }]}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primaryBlue]} />}
                showsVerticalScrollIndicator={false}
            >
                {loading ? (
                    <DashboardSkeleton />
                ) : (
                    <>
                        {/* Premium Hero balance card */}
                        <LinearGradient
                            colors={['#06402B', '#2ABB8C', '#28C794']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.heroCard}
                        >
                            {/* Decorative Background Elements */}
                            <View style={styles.heroDeco1} />
                            <View style={styles.heroDeco2} />

                            <View style={styles.heroHeaderRow}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <Text style={styles.balanceLabel}>Total Balance</Text>
                                    <TouchableOpacity onPress={() => setIsBalanceVisible(!isBalanceVisible)} style={{ marginLeft: 8 }} activeOpacity={0.7}>
                                        <Feather name={isBalanceVisible ? "eye" : "eye-off"} size={16} color="rgba(255,255,255,0.85)" />
                                    </TouchableOpacity>
                                </View>
                                <TouchableOpacity
                                    style={styles.dateFilterBtn}
                                    onPress={openDatePicker}
                                    activeOpacity={0.7}
                                    disabled={isUpdating}
                                >
                                    <Text style={styles.dateFilterText}>
                                        {MONTH_LABELS[selectedMonth - 1]} {selectedYear}
                                    </Text>
                                    <Feather name="chevron-down" size={16} color="#FFFFFF" style={{ marginLeft: 4 }} />
                                </TouchableOpacity>
                            </View>

                            {/* Show stale balance with subtle spinner overlay while updating */}
                            <View>
                                <Text style={[styles.balanceValue, isUpdating && { opacity: 0.4 }]}>
                                    {isBalanceVisible ? `₹ ${formatCurrency(stats.balance)}` : '******'}
                                </Text>
                                {isUpdating && (
                                    <ActivityIndicator
                                        size="small"
                                        color="#FFFFFF"
                                        style={{ position: 'absolute', right: 0, top: 12 }}
                                    />
                                )}
                            </View>

                            <View style={[styles.statsRow, isUpdating && { opacity: 0.4 }]}>
                                <View style={styles.statBox}>
                                    <View style={[styles.statIconWrap, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                                        <Feather name="arrow-down-left" size={16} color="#FFFFFF" />
                                    </View>
                                    <View style={styles.statTexts}>
                                        <Text style={styles.statLabel}>Income</Text>
                                        <Text style={styles.statAmount}>
                                            {isBalanceVisible ? `₹ ${formatCurrency(stats.income)}` : '******'}
                                        </Text>
                                    </View>
                                </View>
                                <View style={styles.statBox}>
                                    <View style={[styles.statIconWrap, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                                        <Feather name="arrow-up-right" size={16} color="#FFFFFF" />
                                    </View>
                                    <View style={styles.statTexts}>
                                        <Text style={styles.statLabel}>Expense</Text>
                                        <Text style={styles.statAmount}>
                                            {isBalanceVisible ? `₹ ${formatCurrency(Math.abs(stats.expenses))}` : '******'}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        </LinearGradient>

                        {/* Quick Actions */}
                        <View style={styles.actionsRow}>
                            {renderActionBtn('zap', 'AI Insights', () => navigation.navigate('Insights'))}
                            {renderActionBtn('pie-chart', 'Budget', () => navigation.navigate('BudgetPlanning'))}
                            {renderActionBtn('file-text', 'Reports', () => navigation.navigate('Reports'))}
                            {renderActionBtn('trending-up', 'Analytics', () => navigation.navigate('AnalystSuite'))}
                        </View>

                        {/* Recent Activity Header */}
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Recent Activity</Text>
                            <TouchableOpacity onPress={() => navigation.navigate('TransactionList')}>
                                <Text style={styles.seeAll}>See All</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Transactions List */}
                        <View style={styles.transactionsContainer}>
                            {transactions.length > 0 ? (
                                transactions.map((item, index) => {
                                    const styleConfig = getCategoryStyles(item.category_name || item.category);
                                    const isIncome = item.type === 'income' || item.amount > 0;
                                    return (
                                        <TouchableOpacity
                                            key={`${item.id}-${index}`}
                                            style={styles.transactionCard}
                                            onPress={() => navigation.navigate('TransactionDetail', { transaction: item })}
                                        >
                                            <View style={[styles.transactionIconBg, { backgroundColor: styleConfig.bg }]}>
                                                {styleConfig.family === 'Ionicons' ? (
                                                    <Ionicons name={styleConfig.icon} size={20} color={styleConfig.fg} />
                                                ) : styleConfig.family === 'MaterialCommunityIcons' ? (
                                                    <MaterialCommunityIcons name={styleConfig.icon} size={20} color={styleConfig.fg} />
                                                ) : (
                                                    <Feather name={styleConfig.icon} size={20} color={styleConfig.fg} />
                                                )}
                                            </View>
                                            <View style={styles.transactionDetails}>
                                                <Text style={styles.transactionTitle} numberOfLines={1}>
                                                    {item.title || item.description || item.category_name || item.category || 'Transaction'}
                                                </Text>
                                                <Text style={styles.transactionDate}>
                                                    {new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                                </Text>
                                            </View>
                                            <View style={styles.transactionAmounts}>
                                                <Text style={[styles.transactionValue, { color: isIncome ? COLORS.iconFgGreen : COLORS.text }]}>
                                                    {isIncome ? '+' : '-'}₹ {formatCurrency(Math.abs(item.amount))}
                                                </Text>
                                                <Text style={styles.transactionCategory}>{item.category_name || item.category}</Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })
                            ) : (
                                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                                    <Text style={{ color: COLORS.textMuted }}>No activity found for this month.</Text>
                                </View>
                            )}
                        </View>

                        {/* Spacing for Tab Bar and Floating Button */}
                        <View style={{ height: 100 }} />
                    </>
                )}
            </ScrollView>

            {/* Custom Date Picker Modal */}
            <Modal
                visible={isDatePickerVisible}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setDatePickerVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select Month</Text>
                            <TouchableOpacity onPress={() => setDatePickerVisible(false)}>
                                <Feather name="x" size={24} color={COLORS.textMuted} />
                            </TouchableOpacity>
                        </View>

                        {/* Year Selector */}
                        <View style={styles.yearSelector}>
                            <TouchableOpacity onPress={() => setTempYear(y => y - 1)} style={styles.yearArrow}>
                                <Feather name="chevron-left" size={24} color={COLORS.text} />
                            </TouchableOpacity>
                            <Text style={styles.yearText}>{tempYear}</Text>
                            <TouchableOpacity onPress={() => setTempYear(y => y + 1)} style={styles.yearArrow}>
                                <Feather name="chevron-right" size={24} color={COLORS.text} />
                            </TouchableOpacity>
                        </View>

                        {/* Month Grid */}
                        <View style={styles.monthGrid}>
                            {MONTH_LABELS.map((m, i) => {
                                const isActive = tempMonth === i + 1;
                                return (
                                    <TouchableOpacity
                                        key={m}
                                        style={[styles.monthChip, isActive && styles.activeMonthChip]}
                                        onPress={() => setTempMonth(i + 1)}
                                    >
                                        <Text style={[styles.monthText, isActive && styles.activeMonthText]}>
                                            {m}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <TouchableOpacity style={styles.applyBtn} onPress={applyDateFilter}>
                            <Text style={styles.applyBtnText}>Apply Filter</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* AI Floating Button */}
            <TouchableOpacity
                style={styles.aiFloatingBtn}
                onPress={() => navigation.navigate('AiAssistant')}
                activeOpacity={0.85}
            >
                <Ionicons name="chatbubble-ellipses" size={26} color="#FFFFFF" />
            </TouchableOpacity>
        </SafeAreaView>
    );
};

const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    scrollContent: {
        paddingHorizontal: SPACING.lg,
        paddingTop: 0, // Removed top padding as header is now fixed
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.lg, // Reduced margin
    },
    userInfo: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarPlaceholder: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#2ABB8C', // Matches primary blue
        marginRight: 12,
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarLetter: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    welcomeText: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontWeight: '500',
        marginBottom: 2,
    },
    userName: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    notificationBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        elevation: 2,
    },
    heroCard: {
        borderRadius: 24,
        padding: 24,
        paddingBottom: 0, // Padding bottom is handled by the stats row
        marginBottom: SPACING.xl,
        overflow: 'hidden',
        elevation: 6,
        shadowColor: '#0F5132',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
    },
    heroDeco1: {
        position: 'absolute',
        top: -50,
        right: -30,
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    heroDeco2: {
        position: 'absolute',
        bottom: 20,
        left: -40,
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
    },
    heroHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    balanceLabel: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.85)',
        fontWeight: '600',
    },
    dateFilterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    dateFilterText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: 'bold',
    },
    balanceValue: {
        fontSize: 36,
        fontWeight: 'bold',
        color: '#FFFFFF',
        marginTop: 8,
        marginBottom: 24,
    },
    statsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(255,255,255,0.15)', // Lighter blue bar at bottom
        marginHorizontal: -24, // Stretch to edges
        paddingHorizontal: 24,
        paddingVertical: 16,
    },
    statBox: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    statIconWrap: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    statTexts: {
        justifyContent: 'center',
    },
    statLabel: {
        fontSize: 12,
        color: 'rgba(255,255,255,0.85)',
        fontWeight: '600',
        marginBottom: 4,
    },
    statAmount: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    actionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: SPACING.xl,
    },
    actionBtn: {
        alignItems: 'center',
        width: (width - SPACING.lg * 2) / 4 - 8,
    },
    actionIconContainer: {
        width: 60,
        height: 60,
        borderRadius: 20,
        backgroundColor: global.isDarkMode ? 'rgba(42, 187, 140, 0.15)' : '#E6F8F0',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
    },
    actionLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: COLORS.text,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    seeAll: {
        color: '#2ABB8C',
        fontWeight: '600',
        fontSize: 14,
    },
    transactionsContainer: {
        marginTop: 8,
    },
    transactionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.02,
        shadowRadius: 5,
        elevation: 1,
    },
    transactionIconBg: {
        width: 48,
        height: 48,
        borderRadius: 14, // Squircle shape
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    transactionDetails: {
        flex: 1,
    },
    transactionTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 4,
    },
    transactionDate: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    transactionAmounts: {
        alignItems: 'flex-end',
    },
    transactionValue: {
        fontSize: 15,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    transactionCategory: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: COLORS.card,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        padding: SPACING.xl,
        paddingBottom: 40,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -5 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 20,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.lg,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    yearSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: SPACING.xl,
    },
    yearArrow: {
        padding: 10,
        backgroundColor: COLORS.background,
        borderRadius: 12,
    },
    yearText: {
        fontSize: 22,
        fontWeight: 'bold',
        color: COLORS.text,
        marginHorizontal: SPACING.xl,
    },
    monthGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: SPACING.xl,
    },
    monthChip: {
        width: '30%',
        paddingVertical: 12,
        backgroundColor: COLORS.background,
        borderRadius: 16,
        alignItems: 'center',
        marginBottom: 12,
    },
    activeMonthChip: {
        backgroundColor: '#2ABB8C',
    },
    monthText: {
        fontSize: 15,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    activeMonthText: {
        color: '#FFFFFF',
    },
    applyBtn: {
        backgroundColor: '#2ABB8C',
        paddingVertical: 16,
        borderRadius: 20,
        alignItems: 'center',
    },
    applyBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
    walletsShortcutCard: {
        marginTop: 16,
        marginBottom: 20,
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E8ECF4',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.03,
        shadowRadius: 10,
        elevation: 2,
    },
    walletsShortcutGradient: {
        padding: 16,
    },
    walletShortcutHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    walletShortcutIconBg: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: '#E6F8F0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    walletShortcutTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#1E293B',
    },
    walletShortcutSubtitle: {
        fontSize: 11,
        color: '#8391A1',
        fontWeight: '500',
        marginTop: 2,
    },
    smsAssistantContainer: {
        marginBottom: 20,
        backgroundColor: COLORS.card,
        borderRadius: 24,
        paddingVertical: 16,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.02,
        shadowRadius: 10,
        elevation: 2,
    },
    smsAssistantHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
        paddingHorizontal: 4,
    },
    smsAssistantTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: COLORS.text,
    },
    smsAlertBadge: {
        backgroundColor: global.isDarkMode ? 'rgba(42,187,140,0.15)' : '#E6F8F0',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    smsAlertBadgeText: {
        fontSize: 10,
        color: '#2ABB8C',
        fontWeight: '800',
    },
    smsScrollContainer: {
        gap: 12,
    },
    smsAlertCard: {
        width: width - 72,
        backgroundColor: COLORS.background,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    smsCardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    bankTagBg: {
        backgroundColor: COLORS.border,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    bankTagText: {
        fontSize: 9,
        fontWeight: '800',
        color: COLORS.textMuted,
    },
    smsTimeText: {
        fontSize: 10,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    smsParsedAmt: {
        fontSize: 14,
        fontWeight: '800',
    },
    smsBodyText: {
        fontSize: 11,
        color: COLORS.textMuted,
        lineHeight: 16,
        marginBottom: 10,
    },
    smsParsedDetailsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    smsParsedDetailChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        gap: 4,
    },
    smsParsedDetailText: {
        fontSize: 10,
        color: COLORS.textMuted,
        fontWeight: '600',
    },
    smsActionsRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 8,
    },
    smsDismissBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.border,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        gap: 4,
    },
    smsDismissBtnText: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '700',
    },
    smsApproveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2ABB8C',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        gap: 4,
    },
    smsApproveBtnText: {
        fontSize: 11,
        color: '#FFFFFF',
        fontWeight: '700',
    },
    smsInboxHeaderDot: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: '#F43F5E',
        width: 16,
        height: 16,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: COLORS.card,
    },
    smsInboxHeaderDotText: {
        color: '#FFFFFF',
        fontSize: 8,
        fontWeight: '900',
        lineHeight: 12,
    },
    unreadBadgeDot: {
        position: 'absolute',
        top: 13,
        right: 13,
        backgroundColor: '#F43F5E',
        width: 8,
        height: 8,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#FFFFFF',
    },
    aiFloatingBtn: {
        position: 'absolute',
        bottom: 85,
        right: 20,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#7C3AED',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#7C3AED',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 8,
        elevation: 10,
        zIndex: 999,
        borderWidth: 2,
        borderColor: '#FFFFFF',
    },
});

export default DashboardScreen;
