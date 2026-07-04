import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, RefreshControl, TouchableOpacity, Dimensions, ActivityIndicator, ScrollView } from 'react-native';
import { Feather, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.76;

const COLORS = {
    primary: '#2ABB8C',
    primaryLight: '#E6F8F0',
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
};

const WALLET_THEMES = {
    'Checking Account': {
        gradient: ['#1E3A8A', '#3B82F6'],
        icon: 'bank',
        chipColor: '#60A5FA',
        cardType: 'BANK ACCOUNT',
        bgPattern: '#1D4ED8'
    },
    'Savings Account': {
        gradient: ['#047857', '#10B981'],
        icon: 'piggy-bank',
        chipColor: '#34D399',
        cardType: 'SAVINGS DEPOSIT',
        bgPattern: '#059669'
    },
    'Credit Card': {
        gradient: ['#0F172A', '#334155'],
        icon: 'credit-card-outline',
        chipColor: '#94A3B8',
        cardType: 'CREDIT LINE',
        bgPattern: '#1E293B'
    },
    'Cash': {
        gradient: ['#B45309', '#F59E0B'],
        icon: 'cash',
        chipColor: '#FBBF24',
        cardType: 'LIQUID CASH',
        bgPattern: '#D97706'
    },
    'Other': {
        gradient: ['#5B21B6', '#8B5CF6'],
        icon: 'wallet-outline',
        chipColor: '#A78BFA',
        cardType: 'DIGITAL WALLET',
        bgPattern: '#7C3AED'
    },
    'default': {
        gradient: ['#374151', '#4B5563'],
        icon: 'wallet',
        chipColor: '#9CA3AF',
        cardType: 'PAYMENT METHOD',
        bgPattern: '#4B5563'
    }
};

const getWalletTheme = (name) => {
    const key = name || '';
    if (WALLET_THEMES[key]) return WALLET_THEMES[key];
    for (const [k, v] of Object.entries(WALLET_THEMES)) {
        if (key.toLowerCase().includes(k.toLowerCase())) return v;
    }
    return WALLET_THEMES.default;
};

// Custom loader skeleton
const WalletSkeletonRow = () => {
    const styles = getStyles();
    return (
        <View style={styles.skeletonRow}>
            <View style={styles.skeletonIcon} />
            <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.skeletonTextLong} />
                <View style={styles.skeletonTextShort} />
            </View>
            <View style={styles.skeletonAmount} />
        </View>
    );
};

const WalletsScreen = ({ navigation }) => {
    const styles = getStyles();
    const { user } = useAuth();
    const [accounts, setAccounts] = useState([]);
    const [allTransactions, setAllTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedWallet, setSelectedWallet] = useState(null);
    const [balances, setBalances] = useState({});

    const fetchData = useCallback(async () => {
        if (!user) return;
        try {
            setLoading(true);
            const userId = await user;

            // Fetch accounts and transactions
            const [accountsRes, transRes] = await Promise.all([
                api.get('/api/accounts'),
                api.get('/api/transactions', { params: { user_id: userId, limit: 100 } })
            ]);

            const accountsList = Array.isArray(accountsRes.data.data)
                ? accountsRes.data.data
                : (Array.isArray(accountsRes.data) ? accountsRes.data : []);

            const transData = transRes.data.data || transRes.data;
            const transList = Array.isArray(transData.transactions) ? transData.transactions : [];

            setAccounts(accountsList);
            setAllTransactions(transList);

            // Compute Wallet Balances from transaction ledger
            const calculatedBalances = {};
            accountsList.forEach(acc => {
                const name = acc.name || acc;
                calculatedBalances[name] = 0;
            });

            transList.forEach(tx => {
                const acc = tx.account || 'Other';
                const amt = tx.amount || 0;
                const isExpense = tx.type === 'expense' || amt < 0;
                const absAmt = Math.abs(amt);

                if (calculatedBalances[acc] === undefined) {
                    calculatedBalances[acc] = 0;
                }

                if (isExpense) {
                    calculatedBalances[acc] -= absAmt;
                } else {
                    calculatedBalances[acc] += absAmt;
                }
            });

            setBalances(calculatedBalances);

            // Auto-select first wallet if none selected
            if (accountsList.length > 0 && !selectedWallet) {
                setSelectedWallet(accountsList[0]);
            }
        } catch (error) {
            console.error('[Wallets Screen Fetch Error]:', error.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, selectedWallet]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    // Filter transactions to show only active wallet
    const selectedWalletName = selectedWallet?.name || selectedWallet || 'Other';
    const filteredTransactions = allTransactions.filter(
        tx => (tx.account || 'Other') === selectedWalletName
    );

    const renderWalletCard = ({ item }) => {
        const itemName = item.name || item;
        const theme = getWalletTheme(itemName);
        const balance = balances[itemName] || 0;
        const isSelected = (selectedWallet?.id || selectedWallet?.name || selectedWallet) === (item.id || item.name || item);

        return (
            <TouchableOpacity
                onPress={() => setSelectedWallet(item)}
                activeOpacity={0.9}
                style={[
                    styles.walletCardContainer,
                    isSelected && styles.walletCardSelected
                ]}
            >
                <LinearGradient
                    colors={theme.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardGradient}
                >
                    {/* Deco Background Overlay */}
                    <View style={[styles.cardDeco, { backgroundColor: theme.bgPattern }]} />

                    {/* Top Panel */}
                    <View style={styles.cardHeader}>
                        <View>
                            <Text style={styles.cardTypeText}>{theme.cardType}</Text>
                            <Text style={styles.cardNameText}>{itemName}</Text>
                        </View>
                        <View style={styles.cardChipContainer}>
                            <MaterialCommunityIcons name={theme.icon} size={24} color="#FFFFFF" />
                        </View>
                    </View>

                    {/* Middle Balance Panel */}
                    <View style={styles.cardBalancePanel}>
                        <Text style={styles.cardBalanceLabel}>AVAILABLE BALANCE</Text>
                        <Text style={styles.cardBalanceValue}>
                            ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Text>
                    </View>

                    {/* Footer Details */}
                    <View style={styles.cardFooter}>
                        <Text style={styles.cardFooterSub}>PAISA TRACKER SECURE</Text>
                        <Text style={styles.cardFooterDigit}>•••• •••• {itemName.length * 7}</Text>
                    </View>
                </LinearGradient>
            </TouchableOpacity>
        );
    };

    const renderTransactionItem = ({ item }) => {
        const isIncome = item.type === 'income' || item.amount > 0;
        const absAmount = Math.abs(item.amount || 0);

        return (
            <TouchableOpacity
                style={styles.txItem}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: item })}
                activeOpacity={0.7}
            >
                <View style={[styles.txIconContainer, { backgroundColor: isIncome ? '#E6F8F0' : '#FFF1F2' }]}>
                    <Feather
                        name={isIncome ? "arrow-down-left" : "arrow-up-right"}
                        size={18}
                        color={isIncome ? '#10B981' : '#F43F5E'}
                    />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                        {item.title || item.description || 'Transaction'}
                    </Text>
                    <Text style={styles.txSub}>
                        {new Date(item.date).toLocaleDateString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                        })}
                    </Text>
                </View>
                <Text style={[styles.txAmount, { color: isIncome ? '#10B981' : COLORS.text }]}>
                    {isIncome ? '+' : '-'}₹{absAmount.toLocaleString('en-IN')}
                </Text>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={22} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>My Digital Wallets</Text>
                <TouchableOpacity onPress={onRefresh} style={styles.backBtn}>
                    <Feather name="refresh-cw" size={18} color={COLORS.text} />
                </TouchableOpacity>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
                }
            >
                {/* Horizontal Wallet Carousel */}
                <View style={{ marginTop: 20 }}>
                    <View style={styles.carouselHeader}>
                        <Text style={styles.carouselTitle}>Payment Sources</Text>
                        <Text style={styles.carouselCount}>{accounts.length} Wallets Active</Text>
                    </View>

                    {loading ? (
                        <View style={{ paddingHorizontal: 20, height: 180, justifyContent: 'center' }}>
                            <ActivityIndicator size="large" color={COLORS.primary} />
                        </View>
                    ) : (
                        <FlatList
                            data={accounts}
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            keyExtractor={(item) => item.id || item._id || item.name || String(item)}
                            renderItem={renderWalletCard}
                            contentContainerStyle={styles.carouselContainer}
                            snapToInterval={CARD_WIDTH + 14}
                            decelerationRate="fast"
                        />
                    )}
                </View>

                {/* Ledger Header */}
                <View style={styles.sectionHeader}>
                    <View>
                        <Text style={styles.sectionTitle}>Account Ledger Audit</Text>
                        <Text style={styles.sectionSubtitle}>
                            {selectedWallet ? `Viewing activity for ${selectedWallet.name || selectedWallet}` : 'Select a wallet above'}
                        </Text>
                    </View>
                    <View style={styles.ledgerCountBadge}>
                        <Text style={styles.ledgerCountText}>{filteredTransactions.length} items</Text>
                    </View>
                </View>

                {/* Transactions Ledger */}
                {loading ? (
                    <View style={styles.skeletonContainer}>
                        {[1, 2, 3].map(i => <WalletSkeletonRow key={i} />)}
                    </View>
                ) : filteredTransactions.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Feather name="credit-card" size={48} color="#CBD5E1" />
                        <Text style={styles.emptyTitle}>No Activity Recorded</Text>
                        <Text style={styles.emptySubtitle}>No transactions logged using this payment method.</Text>
                    </View>
                ) : (
                    <FlatList
                        data={filteredTransactions}
                        keyExtractor={(item, index) => `${item.id || item._id || index}`}
                        renderItem={renderTransactionItem}
                        scrollEnabled={false}
                        contentContainerStyle={styles.list}
                    />
                )}
                {/* Coming Soon Banner */}
                <View style={{
                    marginHorizontal: 20,
                    marginTop: 8,
                    marginBottom: 20,
                    backgroundColor: global.isDarkMode ? 'rgba(124,58,237,0.15)' : '#F5F3FF',
                    borderRadius: 20,
                    padding: 20,
                    borderWidth: 1,
                    borderColor: global.isDarkMode ? 'rgba(124,58,237,0.3)' : '#DDD6FE',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                }}>
                    <View style={{
                        width: 44, height: 44, borderRadius: 14,
                        backgroundColor: global.isDarkMode ? 'rgba(124,58,237,0.25)' : '#EDE9FE',
                        justifyContent: 'center', alignItems: 'center'
                    }}>
                        <Ionicons name="rocket-outline" size={22} color="#7C3AED" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#7C3AED', marginBottom: 2 }}>
                            More Wallet Features Coming Soon
                        </Text>
                        <Text style={{ fontSize: 11, color: COLORS.textMuted, fontWeight: '500' }}>
                            Advanced wallet analytics &amp; smart insights are on the way.
                        </Text>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = () => StyleSheet.create({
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
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: COLORS.text,
    },
    carouselHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 12,
    },
    carouselTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#1E293B',
    },
    carouselCount: {
        fontSize: 12,
        color: '#94A3B8',
        fontWeight: '600',
    },
    carouselContainer: {
        paddingHorizontal: 20,
        paddingBottom: 16,
        gap: 14,
    },
    walletCardContainer: {
        width: CARD_WIDTH,
        height: 180,
        borderRadius: 24,
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 16,
        elevation: 6,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    walletCardSelected: {
        borderColor: '#2ABB8C',
        shadowColor: '#2ABB8C',
        shadowOpacity: 0.15,
        shadowRadius: 20,
    },
    cardGradient: {
        flex: 1,
        padding: 22,
        justifyContent: 'space-between',
    },
    cardDeco: {
        position: 'absolute',
        top: -40,
        right: -40,
        width: 130,
        height: 130,
        borderRadius: 65,
        opacity: 0.12,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    cardTypeText: {
        fontSize: 9,
        fontWeight: '800',
        color: 'rgba(255, 255, 255, 0.7)',
        letterSpacing: 0.8,
    },
    cardNameText: {
        fontSize: 17,
        fontWeight: '800',
        color: '#FFFFFF',
        marginTop: 4,
    },
    cardChipContainer: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardBalancePanel: {
        marginTop: 10,
    },
    cardBalanceLabel: {
        fontSize: 8,
        fontWeight: '800',
        color: 'rgba(255, 255, 255, 0.7)',
        letterSpacing: 0.5,
    },
    cardBalanceValue: {
        fontSize: 24,
        fontWeight: '900',
        color: '#FFFFFF',
        marginTop: 4,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardFooterSub: {
        fontSize: 8,
        fontWeight: '800',
        color: 'rgba(255, 255, 255, 0.6)',
        letterSpacing: 0.5,
    },
    cardFooterDigit: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 1,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginTop: 16,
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
    ledgerCountBadge: {
        backgroundColor: '#E6F8F0',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 10,
    },
    ledgerCountText: {
        fontSize: 11,
        color: '#2ABB8C',
        fontWeight: '800',
    },
    list: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    txItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.01,
        shadowRadius: 5,
        elevation: 1,
    },
    txIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 12,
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
    txSub: {
        fontSize: 11,
        color: '#94A3B8',
        fontWeight: '500',
    },
    txAmount: {
        fontSize: 14,
        fontWeight: '800',
    },
    skeletonContainer: {
        paddingHorizontal: 20,
        gap: 10,
    },
    skeletonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    skeletonIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        marginRight: 14,
    },
    skeletonTextLong: {
        width: 130,
        height: 14,
        borderRadius: 4,
        backgroundColor: '#F1F5F9',
    },
    skeletonTextShort: {
        width: 70,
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

export default WalletsScreen;
