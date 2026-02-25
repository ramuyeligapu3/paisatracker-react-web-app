// src/screens/DashboardScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import StatCard from '../components/StatCard';
import TransactionItem from '../components/TransactionItem';
import { MaterialIcons } from '@expo/vector-icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const { width } = Dimensions.get('window');

const FEATURES = [
    { id: 'charts', label: 'Charts', icon: 'pie-chart-outline', screen: 'Charts', color: '#4E7A5E' },
    { id: 'reports', label: 'Reports', icon: 'description', screen: 'Reports', color: '#E88D67' },
    { id: 'budgets', label: 'Budgets', icon: 'account-balance-wallet', screen: 'Budgets', color: '#85ADC8' },
    { id: 'goals', label: 'Goals', icon: 'stars', screen: 'Goals', color: '#D4AF37' },
    { id: 'recurring', label: 'Auto', icon: 'sync', screen: 'Recurring', color: '#9B6B9E' },
    { id: 'history', label: 'History', icon: 'history', screen: 'TransactionList', color: '#7E7E7E' },
    { id: 'insights', label: 'Insights', icon: 'lightbulb-outline', screen: 'Insights', color: '#83B692' },
    { id: 'export', label: 'Export', icon: 'file-download', screen: 'Export', color: '#4A90E2' },
];

const DashboardScreen = ({ navigation }) => {
    const { user, logout } = useAuth();
    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [stats, setStats] = useState({ balance: 0, income: 0, expenses: 0 });
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [fetchError, setFetchError] = useState(null);
    const [isBalanceVisible, setIsBalanceVisible] = useState(false); // Hidden by default for privacy

    const fetchData = useCallback(async () => {
        if (!user) return;

        try {
            const userId = String(user);
            console.log('[Dashboard] Fetching data for user:', userId);

            // Fetch Stats and Recent Transactions (using limit 3 like web)
            const statsParams = { month: selectedMonth, year: selectedYear };

            const [statsRes, transRes] = await Promise.all([
                api.get(`/api/transactions/monthly_summary/${userId}`, { params: statsParams }),
                api.get('/api/transactions', { params: { user_id: userId, limit: 3 } })
            ]);

            if (statsRes.data?.success) {
                const statsData = statsRes.data.data || {};
                setStats({
                    balance: statsData.netBalance || 0,
                    income: statsData.totalIncome || 0,
                    expenses: statsData.totalExpenses || 0
                });
            }

            // Web-style robust mapping
            const transBody = transRes.data;
            if (transBody) {
                const data = transBody.data || transBody;
                const loadedTransactions = Array.isArray(data.transactions) ? data.transactions : [];
                console.log(`[Dashboard] Sync complete: ${loadedTransactions.length} items.`);
                setTransactions(loadedTransactions);
                setFetchError(null);
            }
        } catch (error) {
            const errorMsg = error.response?.data?.message || error.message;
            console.log('[Dashboard Fetch Error]:', errorMsg);
            setFetchError(errorMsg);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, selectedMonth, selectedYear]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    if (loading && !refreshing) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
                }
            >
                <View style={styles.header}>
                    <View>
                        <Text style={styles.welcomeText}>Hello Zen User,</Text>
                        <Text style={styles.headerTitle}>Financial Zen</Text>
                    </View>
                </View>

                {/* Hero Balance Card */}
                <View style={[styles.heroCard, { backgroundColor: '#1A362B' }]}>
                    <View style={styles.heroGlow} />
                    <View style={styles.heroTopRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text style={styles.balanceLabel}>TOTAL BALANCE</Text>
                            <TouchableOpacity
                                onPress={() => setIsBalanceVisible(!isBalanceVisible)}
                                style={{ marginLeft: 8, padding: 4 }}
                            >
                                <MaterialIcons
                                    name={isBalanceVisible ? "visibility" : "visibility-off"}
                                    size={16}
                                    color="rgba(255,255,255,0.7)"
                                />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.proBadge}>
                            <MaterialIcons name="workspace-premium" size={12} color="#D4AF37" />
                            <Text style={styles.proText}>PRO</Text>
                        </View>
                    </View>
                    <Text style={styles.balanceValue}>
                        {isBalanceVisible ? `₹${String(stats.balance)}` : '₹••••••'}
                    </Text>

                    <View style={styles.heroFooter}>
                        <View style={styles.heroFooterItem}>
                            <MaterialIcons name="verified" size={14} color="rgba(255,255,255,0.8)" />
                            <Text style={styles.heroFooterText}>Zen Premium Active</Text>
                        </View>
                        <View style={styles.heroDivider} />
                        <Text style={styles.heroFooterText}>On Track</Text>
                    </View>
                </View>

                {/* Time Filter */}
                <View style={styles.filterContainer}>
                    <View style={styles.yearRow}>
                        <TouchableOpacity onPress={() => setSelectedYear(y => y - 1)} style={styles.yearArrow}>
                            <MaterialIcons name="chevron-left" size={20} color={COLORS.textMuted} />
                        </TouchableOpacity>
                        <Text style={styles.yearText}>{selectedYear}</Text>
                        <TouchableOpacity onPress={() => setSelectedYear(y => y + 1)} style={styles.yearArrow}>
                            <MaterialIcons name="chevron-right" size={20} color={COLORS.textMuted} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthScroll} contentContainerStyle={styles.monthScrollContent}>
                        {MONTHS.map((m, i) => (
                            <TouchableOpacity
                                key={m}
                                style={[styles.monthChip, selectedMonth === i + 1 && styles.activeMonthChip]}
                                onPress={() => setSelectedMonth(i + 1)}
                            >
                                <Text style={[styles.monthText, selectedMonth === i + 1 && styles.activeMonthText]}>
                                    {m}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                <View style={styles.statsGrid}>
                    <StatCard
                        label="Monthly Income"
                        value={isBalanceVisible ? `₹${String(stats.income)}` : '₹••••'}
                        color={COLORS.success}
                        icon="arrow-downward"
                    />
                    <StatCard
                        label="Monthly Expenses"
                        value={isBalanceVisible ? `₹${String(Math.abs(stats.expenses))}` : '₹••••'}
                        color={COLORS.danger}
                        icon="arrow-upward"
                    />
                </View>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>App Features</Text>
                </View>

                <View style={styles.featureGrid}>
                    {FEATURES.map((feature) => (
                        <TouchableOpacity
                            key={feature.id}
                            style={styles.featureItem}
                            onPress={() => navigation.navigate(feature.screen, {
                                month: selectedMonth,
                                year: selectedYear
                            })}
                            activeOpacity={0.7}
                        >
                            <View style={[styles.featureIconContainer, { backgroundColor: `${feature.color}15` }]}>
                                <MaterialIcons name={feature.icon} size={22} color={feature.color} />
                            </View>
                            <Text style={styles.featureLabel} numberOfLines={1}>{feature.label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Recent Activity</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('TransactionList', { month: selectedMonth, year: selectedYear })}>
                        <Text style={styles.seeAll}>See All</Text>
                    </TouchableOpacity>
                </View>

                {fetchError ? (
                    <View style={styles.errorState}>
                        <MaterialIcons name="error-outline" size={48} color={COLORS.danger} />
                        <Text style={styles.errorText}>Data sync paused</Text>
                        <Text style={styles.errorSubtext}>{fetchError}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={onRefresh}>
                            <Text style={styles.retryText}>Tap to Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : transactions.length > 0 ? (
                    transactions.map((item, index) => (
                        <TransactionItem key={item.id || String(index)} transaction={item} />
                    ))
                ) : (
                    <View style={styles.emptyState}>
                        <View style={styles.emptyStateIcon}>
                            <MaterialIcons name="auto-awesome" size={32} color={COLORS.primary} style={{ opacity: 0.3 }} />
                        </View>
                        <Text style={styles.emptyText}>No transactions yet.</Text>
                        <Text style={styles.emptySubtext}>Your Zen journey starts with your first entry!</Text>
                    </View>
                )}

                {/* Branding Footer Section */}
                <View style={styles.brandingSection}>
                    <Text style={styles.brandingHashtag}>#Paisaatracker</Text>
                    <View style={styles.brandingRow}>
                        <Text style={styles.brandingIcon}>🇮🇳</Text>
                        <Text style={styles.brandingText}>Made for India</Text>
                    </View>
                    <View style={styles.brandingRow}>
                        <Text style={styles.brandingIcon}>❤️</Text>
                        <Text style={styles.brandingText}>Crafted with Zen</Text>
                    </View>
                </View>

                {/* Extra padding for Fixed Footer */}
                <View style={{ height: 120 }} />
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={styles.addEntryBtn}
                    onPress={() => navigation.navigate('AddTransaction')}
                    activeOpacity={0.9}
                >
                    <View style={styles.btnContent}>
                        <MaterialIcons name="add" size={24} color="white" />
                        <Text style={styles.addEntryText}>Add New Entry</Text>
                    </View>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    scrollContent: {
        padding: SPACING.lg,
        paddingTop: SPACING.xs, // Reduced to bring content higher
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md, // Reduced from xl
        marginTop: 0, // Reduced from sm
    },
    welcomeText: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontWeight: '500',
        marginBottom: 2,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: COLORS.primary,
        letterSpacing: -0.5,
    },
    heroCard: {
        backgroundColor: COLORS.primary,
        borderRadius: 28,
        padding: 24,
        marginBottom: SPACING.xl,
        overflow: 'hidden',
        elevation: 12,
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
    },
    heroGlow: {
        position: 'absolute',
        top: -50,
        right: -50,
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: 'rgba(255,255,255,0.1)',
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    proBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 175, 55, 0.2)', // Soft gold
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.4)',
    },
    proText: {
        color: '#D4AF37', // Gold text
        fontSize: 10,
        fontWeight: 'bold',
        marginLeft: 4,
        letterSpacing: 1,
    },
    balanceLabel: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.7)',
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
    },
    balanceValue: {
        fontSize: 42,
        fontWeight: 'bold',
        color: 'white',
        marginVertical: 12,
        letterSpacing: -1,
    },
    heroFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
        paddingTop: 16,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.1)',
    },
    heroFooterItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    heroFooterText: {
        fontSize: 12,
        color: 'rgba(255,255,255,0.6)',
        fontWeight: '600',
        marginLeft: 4,
    },
    heroDivider: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.3)',
        marginHorizontal: 12,
    },
    filterContainer: {
        marginBottom: SPACING.xl,
    },
    yearRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    yearArrow: {
        padding: 8,
    },
    yearText: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
        marginHorizontal: SPACING.xl,
    },
    monthScroll: {
        flexGrow: 0,
    },
    monthScrollContent: {
        paddingHorizontal: 0,
    },
    monthChip: {
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: 'white',
        marginRight: 10,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.05)',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.03,
        shadowRadius: 4,
    },
    activeMonthChip: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
        elevation: 6,
        shadowOpacity: 0.2,
    },
    monthText: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontWeight: '600',
    },
    activeMonthText: {
        color: 'white',
        fontWeight: 'bold',
    },
    statsGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: SPACING.xl,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.lg,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
        letterSpacing: -0.5,
    },
    seeAll: {
        color: COLORS.primary,
        fontWeight: 'bold',
        fontSize: 14,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
        backgroundColor: 'white',
        borderRadius: 24,
        borderStyle: 'dashed',
        borderWidth: 2,
        borderColor: 'rgba(0,0,0,0.05)',
    },
    emptyStateIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    emptySubtext: {
        fontSize: 14,
        color: COLORS.textMuted,
        marginTop: 6,
        textAlign: 'center',
        paddingHorizontal: 40,
    },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        paddingHorizontal: 20,
        paddingBottom: 30, // Account for modern phone notches
        paddingTop: 15,
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.05)',
        elevation: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
    },
    addEntryBtn: {
        backgroundColor: COLORS.primary,
        borderRadius: 20,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 8,
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    btnContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    addEntryText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
        marginLeft: 8,
    },
    featureGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
        marginBottom: SPACING.xl,
        marginHorizontal: -6,
    },
    featureItem: {
        width: (width - SPACING.lg * 2 - 36) / 4,
        backgroundColor: COLORS.card,
        borderRadius: 20,
        paddingVertical: 18,
        alignItems: 'center',
        marginBottom: 12,
        marginHorizontal: 6,
        elevation: 8,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.02)',
    },
    featureIconContainer: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    featureLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: COLORS.text,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        textAlign: 'center',
    },
    errorState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: SPACING.xl,
        backgroundColor: COLORS.card,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.danger + '20',
        elevation: 4,
    },
    errorText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
        marginTop: 12,
    },
    errorSubtext: {
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 6,
        textAlign: 'center',
        paddingHorizontal: SPACING.xl,
    },
    retryBtn: {
        marginTop: 20,
        paddingHorizontal: 24,
        paddingVertical: 12,
        backgroundColor: COLORS.primary,
        borderRadius: 24,
    },
    retryText: {
        color: 'white',
        fontSize: 13,
        fontWeight: 'bold',
    },
    brandingSection: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 40,
        paddingBottom: 20,
        opacity: 0.6,
    },
    brandingHashtag: {
        fontSize: 36,
        fontWeight: '900',
        color: '#D4AF37', // Premium Gold text
        opacity: 0.8,
        marginBottom: 12,
        letterSpacing: -1.5,
        textShadowColor: 'rgba(212, 175, 55, 0.3)',
        textShadowOffset: { width: 0, height: 4 },
        textShadowRadius: 8,
    },
    brandingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
    },
    brandingIcon: {
        fontSize: 14,
        marginRight: 8,
    },
    brandingText: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontWeight: '600',
    },
});

export default DashboardScreen;
