// src/screens/TransactionListScreen.js
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, SafeAreaView, ActivityIndicator, RefreshControl, TouchableOpacity, Dimensions, TextInput, DeviceEventEmitter } from 'react-native';
import { MaterialIcons, Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING } from '../theme/theme';
import HistorySkeleton from '../components/HistorySkeleton';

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

const TransactionListScreen = ({ route, navigation }) => {
    const styles = getStyles();
    const { user } = useAuth();
    const { month, year } = route?.params || {};

    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [page, setPage] = useState(1);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const LIMIT = 15;
    const isFetching = useRef(false);

    const fetchTransactions = async (pageNum = 1, shouldRefresh = false) => {
        if (!user) return;
        // Prevent concurrent fetches — skip if one is already running
        if (isFetching.current && !shouldRefresh) return;
        isFetching.current = true;
        try {
            if (shouldRefresh) {
                setRefreshing(true);
                setHasMore(true); // Allow pagination again after a manual refresh
            } else if (pageNum === 1) {
                setLoading(true);
                setHasMore(true);
            } else {
                setLoadingMore(true);
            }

            const userId = await user;
            const params = { user_id: userId, page: pageNum, limit: LIMIT };

            if (searchQuery.trim()) {
                params.search = searchQuery.trim();
            }

            if (month && year) {
                params.start_date = new Date(year, month - 1, 1).toISOString();
                params.end_date = new Date(year, month, 0, 23, 59, 59, 999).toISOString();
            }

            const res = await api.get('/api/transactions', { params });
            const responseData = res.data.data || res.data;
            const newTransactions = Array.isArray(responseData.transactions) ? responseData.transactions : [];

            setHasMore(newTransactions.length === LIMIT);

            if (pageNum === 1) {
                setTransactions(newTransactions);
            } else {
                setTransactions(prev => {
                    const existingIds = new Set(prev.map(t => t.id));
                    const uniqueNew = newTransactions.filter(t => !existingIds.has(t.id));
                    return [...prev, ...uniqueNew];
                });
            }
            setPage(pageNum);
        } catch (error) {
            console.log('[List Error]:', error.message);
            // Stop pagination attempts on any network/server error
            setHasMore(false);
        } finally {
            isFetching.current = false;
            setLoading(false);
            setRefreshing(false);
            setLoadingMore(false);
        }
    };

    // Fetch on mount and listen to refresh events
    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchTransactions(1);
        }, 500);

        const subscription = DeviceEventEmitter.addListener('refresh_transactions', () => {
            fetchTransactions(1);
        });

        return () => {
            clearTimeout(timeoutId);
            subscription.remove();
        };
    }, [user, month, year]);

    // Debounced fetch for search query changes
    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchTransactions(1);
        }, 500);
        return () => clearTimeout(timeoutId);
    }, [searchQuery]);

    const renderTransaction = ({ item }) => {
        const style = getCategoryStyles(item.category_name || item.category);
        const isIncome = item.type === 'income' || item.amount > 0;
        const absAmount = Math.abs(item.amount || 0);

        return (
            <TouchableOpacity
                style={styles.card}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: item })}
                activeOpacity={0.7}
            >
                <View style={[styles.iconBox, { backgroundColor: style.bg }]}>
                    {style.family === 'MaterialCommunityIcons' ? (
                        <MaterialCommunityIcons name={style.icon} size={20} color={style.fg} />
                    ) : style.family === 'Ionicons' ? (
                        <Ionicons name={style.icon} size={20} color={style.fg} />
                    ) : (
                        <Feather name={style.icon} size={20} color={style.fg} />
                    )}
                </View>
                <View style={styles.details}>
                    <Text style={styles.title} numberOfLines={1}>
                        {item.title || item.description || item.category_name || item.category || 'Transaction'}
                    </Text>
                    <Text style={styles.date}>
                        {new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} • {item.category_name || item.category || 'Other'}
                    </Text>
                </View>
                <View style={styles.amountBox}>
                    <Text style={[styles.amount, { color: isIncome ? '#2ABB8C' : COLORS.text }]}>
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
                    <Ionicons name="arrow-back" size={24} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Transaction History</Text>
                <View style={{ width: 40 }} />
            </View>

            {/* Search Bar */}
            <View style={styles.searchContainer}>
                <Feather name="search" size={20} color="#8E8E93" />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search transactions..."
                    placeholderTextColor="#8E8E93"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <MaterialIcons name="close" size={20} color="#8E8E93" />
                    </TouchableOpacity>
                )}
            </View>

            {loading && !refreshing && page === 1 ? (
                <HistorySkeleton />
            ) : (
                <FlatList
                    data={transactions}
                    keyExtractor={(item, index) => `${item.id}-${index}`}
                    renderItem={renderTransaction}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={() => fetchTransactions(1, true)} colors={['#2ABB8C']} />
                    }
                    onEndReached={() => hasMore && fetchTransactions(page + 1)}
                    onEndReachedThreshold={0.5}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Feather name="file-text" size={60} color="#E5E7EB" />
                            <Text style={styles.emptyTitle}>No History Found</Text>
                            <Text style={styles.emptyText}>Your transactions will appear here.</Text>
                        </View>
                    }
                    ListFooterComponent={() => loadingMore && (
                        <ActivityIndicator style={{ padding: 20 }} color="#2ABB8C" />
                    )}
                />
            )}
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
        paddingTop: 35,
        paddingBottom: 15,
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    iconBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: COLORS.text,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        marginHorizontal: 20,
        marginTop: 10,
        marginBottom: 5,
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        elevation: 2,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 16,
        color: COLORS.text,
    },
    list: {
        padding: 20,
        paddingBottom: 40,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.03,
        shadowRadius: 10,
        elevation: 2,
    },
    iconBox: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    details: {
        flex: 1,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
        marginBottom: 4,
    },
    date: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    amountBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    amount: {
        fontSize: 15,
        fontWeight: '800',
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    empty: {
        alignItems: 'center',
        marginTop: 100,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: COLORS.text,
        marginTop: 15,
    },
    emptyText: {
        fontSize: 14,
        color: COLORS.textMuted,
        marginTop: 5,
    }
});

export default TransactionListScreen;
