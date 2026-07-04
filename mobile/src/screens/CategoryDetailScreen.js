import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, RefreshControl, TouchableOpacity, Dimensions, ScrollView } from 'react-native';
import { Feather, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const CATEGORY_THEMES = {
    'housing': { icon: 'home-outline', colors: ['#3B82F6', '#2563EB'], bg: '#E0F2FE', text: '#3B82F6' },
    'housing/rent': { icon: 'home-city-outline', colors: ['#3B82F6', '#2563EB'], bg: '#E0F2FE', text: '#3B82F6' },
    'home': { icon: 'home-outline', colors: ['#3B82F6', '#2563EB'], bg: '#E0F2FE', text: '#3B82F6' },
    'food & dining': { icon: 'food-fork-drink', colors: ['#F59E0B', '#D97706'], bg: '#FEF3C7', text: '#D97706' },
    'groceries': { icon: 'cart-outline', colors: ['#10B981', '#059669'], bg: '#D1FAE5', text: '#059669' },
    'transportation': { icon: 'car-outline', colors: ['#8B5CF6', '#7C3AED'], bg: '#EDE9FE', text: '#7C3AED' },
    'fuel': { icon: 'gas-station', colors: ['#F43F5E', '#E11D48'], bg: '#FFE4E6', text: '#E11D48' },
    'travel': { icon: 'airplane', colors: ['#F97316', '#EA580C'], bg: '#FFEDD5', text: '#EA580C' },
    'utilities': { icon: 'lightning-bolt-outline', colors: ['#0284C7', '#0369A1'], bg: '#E0F2FE', text: '#0369A1' },
    'bills & utilities': { icon: 'receipt', colors: ['#0284C7', '#0369A1'], bg: '#E0F2FE', text: '#0369A1' },
    'entertainment': { icon: 'movie-outline', colors: ['#EC4899', '#DB2777'], bg: '#FCE7F3', text: '#DB2777' },
    'shopping': { icon: 'shopping-outline', colors: ['#14B8A6', '#0D9488'], bg: '#CCFBF1', text: '#0D9488' },
    'health': { icon: 'hospital-box-outline', colors: ['#10B981', '#059669'], bg: '#D1FAE5', text: '#059669' },
    'healthcare': { icon: 'hospital-box-outline', colors: ['#10B981', '#059669'], bg: '#D1FAE5', text: '#059669' },
    'education': { icon: 'school-outline', colors: ['#EAB308', '#CA8A04'], bg: '#FEF9C3', text: '#CA8A04' },
    'income': { icon: 'cash-multiple', colors: ['#22C55E', '#16A34A'], bg: '#E6F8F0', text: '#16A34A' },
    'default': { icon: 'dots-horizontal', colors: ['#6B7280', '#4B5563'], bg: '#F3F4F6', text: '#4B5563' }
};

const getCategoryTheme = (catName) => {
    const key = (catName || '').toLowerCase();
    for (const [k, v] of Object.entries(CATEGORY_THEMES)) {
        if (key.includes(k) || k.includes(key)) return v;
    }
    return CATEGORY_THEMES.default;
};

const COLORS = {
    primary: '#2ABB8C',
    primaryLight: '#E6F8F0',
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
};

// Shimmer Skeleton for ultra-premium perceived load
const ShimmerRow = () => (
    <View style={styles.skeletonCard}>
        <View style={styles.skeletonIcon} />
        <View style={{ flex: 1, gap: 6 }}>
            <View style={styles.skeletonTitle} />
            <View style={styles.skeletonDate} />
        </View>
        <View style={styles.skeletonAmount} />
    </View>
);

const CategoryDetailScreen = ({ route, navigation }) => {
    const { user } = useAuth();
    const { category, amount, percentage, startDate, endDate, periodLabel } = route?.params || {};

    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const theme = getCategoryTheme(category || '');

    const fetchTransactions = useCallback(async () => {
        if (!user) return;
        try {
            setLoading(true);
            const userId = await user;
            const params = {
                user_id: userId,
                category: category,
                limit: 50
            };
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;

            const res = await api.get('/api/transactions', { params });
            const responseData = res.data.data || res.data;
            const list = Array.isArray(responseData.transactions) ? responseData.transactions : [];
            setTransactions(list);
        } catch (error) {
            console.error('[CategoryDetails Fetch Error]:', error.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, category, startDate, endDate]);

    useEffect(() => {
        fetchTransactions();
    }, [fetchTransactions]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchTransactions();
    };

    const renderItem = ({ item }) => {
        const isIncome = item.type === 'income' || item.amount > 0;
        const absAmount = Math.abs(item.amount || 0);

        return (
            <TouchableOpacity 
                style={styles.txCard}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: item })}
                activeOpacity={0.7}
            >
                <View style={[styles.txIconBg, { backgroundColor: theme.bg }]}>
                    <MaterialCommunityIcons name={theme.icon} size={20} color={theme.text} />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                        {item.title || item.description || 'Transaction'}
                    </Text>
                    <Text style={styles.txDate}>
                        {new Date(item.date).toLocaleDateString('en-IN', { 
                            month: 'short', 
                            day: 'numeric',
                            year: 'numeric'
                        })}
                    </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.txAmount, { color: isIncome ? '#10B981' : COLORS.text }]}>
                        {isIncome ? '+' : '-'}₹{absAmount.toLocaleString('en-IN')}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color="#D1D5DB" />
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
                    <Ionicons name="arrow-back" size={22} color="#1E232C" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>{category || 'Category'} Audit</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                {/* Hero Card details wrapped in stunning customized theme gradient */}
                <LinearGradient
                    colors={theme.colors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroCard}
                >
                    <View style={styles.heroGlassContainer}>
                        <View style={styles.heroIconBg}>
                            <MaterialCommunityIcons name={theme.icon} size={32} color="#FFFFFF" />
                        </View>
                        <Text style={styles.heroLabel}>
                            TOTAL OUTFLOW {periodLabel ? `FOR ${periodLabel.toUpperCase()}` : 'THIS PERIOD'}
                        </Text>
                        <Text style={styles.heroAmount}>
                            ₹{(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Text>
                        {percentage !== undefined && (
                            <View style={styles.glassBadge}>
                                <Text style={styles.glassBadgeText}>{percentage}% of overall spend</Text>
                            </View>
                        )}
                    </View>
                </LinearGradient>

                {/* Bento Secondary Metrics Grid */}
                <View style={styles.bentoGrid}>
                    <View style={styles.bentoCard}>
                        <View style={styles.bentoHeader}>
                            <Feather name="activity" size={14} color="#64748B" />
                            <Text style={styles.bentoLabel}>TOTAL COUNT</Text>
                        </View>
                        <Text style={styles.bentoValue}>{transactions.length} txs</Text>
                        <Text style={styles.bentoSub}>Logged in interval</Text>
                    </View>

                    <View style={styles.bentoCard}>
                        <View style={styles.bentoHeader}>
                            <Feather name="trending-up" size={14} color="#64748B" />
                            <Text style={styles.bentoLabel}>AVG TRANSACTION</Text>
                        </View>
                        <Text style={styles.bentoValue}>
                            ₹{transactions.length > 0 ? Math.round(Math.abs(amount || 0) / transactions.length).toLocaleString('en-IN') : '0'}
                        </Text>
                        <Text style={styles.bentoSub}>Estimated velocity</Text>
                    </View>
                </View>

                {/* Transaction Title */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Transactions Audit Trail</Text>
                    <Text style={styles.sectionSubtitle}>
                        {periodLabel ? `Filtered bounds: ${periodLabel}` : 'Showing latest 50 records'}
                    </Text>
                </View>

                {/* List Body */}
                {loading && !refreshing ? (
                    <View style={styles.loadingContainer}>
                        {[1, 2, 3, 4].map(i => <ShimmerRow key={i} />)}
                    </View>
                ) : transactions.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Feather name="file-text" size={54} color="#CBD5E1" />
                        <Text style={styles.emptyTitle}>No Entries Found</Text>
                        <Text style={styles.emptySubtitle}>No records logged for this interval.</Text>
                    </View>
                ) : (
                    <FlatList
                        data={transactions}
                        keyExtractor={(item, index) => `${item.id}-${index}`}
                        renderItem={renderItem}
                        scrollEnabled={false}
                        contentContainerStyle={styles.list}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
                        }
                    />
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 16,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    iconBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#1E232C',
    },
    heroCard: {
        marginHorizontal: 20,
        marginTop: 20,
        borderRadius: 28,
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 8,
    },
    heroGlassContainer: {
        padding: 26,
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)', // High-end frost overlay
    },
    heroIconBg: {
        width: 56,
        height: 56,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        backgroundColor: 'rgba(255, 255, 255, 0.2)', // Squircle frost badge
    },
    heroLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: 'rgba(255, 255, 255, 0.8)',
        letterSpacing: 0.8,
        marginBottom: 8,
    },
    heroAmount: {
        fontSize: 32,
        fontWeight: '900',
        color: '#FFFFFF',
        marginBottom: 16,
    },
    glassBadge: {
        backgroundColor: 'rgba(255, 255, 255, 0.18)',
        paddingHorizontal: 14,
        paddingVertical: 5,
        borderRadius: 12,
    },
    glassBadgeText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#FFFFFF',
    },
    bentoGrid: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        marginTop: 16,
        gap: 12,
    },
    bentoCard: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.02,
        shadowRadius: 8,
        elevation: 2,
    },
    bentoHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 10,
    },
    bentoLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: '#64748B',
        letterSpacing: 0.5,
    },
    bentoValue: {
        fontSize: 16,
        fontWeight: '800',
        color: '#1E293B',
        marginBottom: 4,
    },
    bentoSub: {
        fontSize: 10,
        color: '#94A3B8',
        fontWeight: '500',
    },
    sectionHeader: {
        paddingHorizontal: 20,
        marginTop: 26,
        marginBottom: 14,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#1E293B',
    },
    sectionSubtitle: {
        fontSize: 12,
        color: '#94A3B8',
        fontWeight: '500',
        marginTop: 2,
    },
    list: {
        paddingHorizontal: 20,
    },
    txCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 14,
        marginBottom: 10,
        marginHorizontal: 20,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.01,
        shadowRadius: 5,
        elevation: 1,
    },
    txIconBg: {
        width: 42,
        height: 42,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    txTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 4,
    },
    txDate: {
        fontSize: 11,
        color: '#94A3B8',
        fontWeight: '500',
    },
    txAmount: {
        fontSize: 14,
        fontWeight: '800',
    },
    loadingContainer: {
        paddingHorizontal: 20,
        gap: 10,
    },
    skeletonCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    skeletonIcon: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: '#F1F5F9',
        marginRight: 14,
    },
    skeletonTitle: {
        width: 120,
        height: 14,
        borderRadius: 4,
        backgroundColor: '#F1F5F9',
    },
    skeletonDate: {
        width: 60,
        height: 10,
        borderRadius: 3,
        backgroundColor: '#F1F5F9',
    },
    skeletonAmount: {
        width: 50,
        height: 14,
        borderRadius: 4,
        backgroundColor: '#F1F5F9',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#475569',
        marginTop: 16,
    },
    emptySubtitle: {
        fontSize: 12,
        color: '#94A3B8',
        fontWeight: '500',
        marginTop: 4,
    }
});

export default CategoryDetailScreen;
