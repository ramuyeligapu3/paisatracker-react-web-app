// src/screens/TransactionListScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, SafeAreaView, ActivityIndicator, RefreshControl } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import TransactionItem from '../components/TransactionItem';

const TransactionListScreen = ({ route }) => {
    const { user } = useAuth();
    const { month, year } = route.params || {};

    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Pagination state
    const [page, setPage] = useState(1);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const LIMIT = 20;

    const fetchTransactions = useCallback(async (pageNum = 1, shouldRefresh = false) => {
        if (!user) return;
        try {
            if (shouldRefresh) setRefreshing(true);
            else if (pageNum === 1) setLoading(true);
            else setLoadingMore(true);

            const userId = String(user);
            const params = { user_id: userId, page: pageNum, limit: LIMIT };

            if (month && year) {
                params.start_date = new Date(year, month - 1, 1).toISOString();
                params.end_date = new Date(year, month, 0, 23, 59, 59, 999).toISOString();
            }

            const res = await api.get('/api/transactions', { params });
            const responseBody = res.data;

            if (responseBody) {
                // The backend might return the data directly {total, transactions} or wrapped {success, data}
                const responseData = responseBody.data || responseBody;
                const newTransactions = Array.isArray(responseData.transactions) ? responseData.transactions : [];
                const totalCount = responseData.total || 0;

                if (pageNum === 1) {
                    setTransactions(newTransactions);
                } else {
                    setTransactions(prev => [...prev, ...newTransactions]);
                }

                // If the total currently loaded transactions + new ones is >= total available, no more pages
                const loadedCount = pageNum === 1 ? newTransactions.length : (transactions.length + newTransactions.length);
                setHasMore(loadedCount < totalCount && newTransactions.length > 0);

                setPage(pageNum);
            }
        } catch (error) {
            console.log('[List Error]:', error.response?.data || error.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingMore(false);
        }
    }, [user, month, year]);

    useEffect(() => {
        fetchTransactions(1);
    }, [fetchTransactions]);

    const onRefresh = () => {
        fetchTransactions(1, true);
    };

    const loadMore = () => {
        if (!loadingMore && hasMore && !loading && !refreshing) {
            fetchTransactions(page + 1);
        }
    };

    const renderFooter = () => {
        if (!loadingMore) return <View style={{ height: 20 }} />;
        return (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={COLORS.primary} />
            </View>
        );
    };

    if (loading && !refreshing) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <FlatList
                data={transactions}
                keyExtractor={(item, index) => item.id || String(index)}
                renderItem={({ item }) => <TransactionItem transaction={item} />}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
                }
                onEndReached={loadMore}
                onEndReachedThreshold={0.5}
                ListFooterComponent={renderFooter}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <MaterialIcons name="receipt-long" size={64} color={COLORS.border} style={{ marginBottom: 16 }} />
                        <Text style={styles.emptyTitle}>No Transactions Yet</Text>
                        <Text style={styles.emptyText}>Your transaction history for this period is clear.</Text>
                    </View>
                }
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.background,
    },
    listContent: {
        padding: SPACING.md,
        flexGrow: 1, // Ensures empty state can center properly
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: '50%', // Centers it if the list is empty
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 8,
    },
    emptyText: {
        color: COLORS.textMuted,
        fontSize: 14,
        textAlign: 'center',
    },
});

export default TransactionListScreen;
