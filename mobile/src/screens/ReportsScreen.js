import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl, TextInput } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ReportsScreen = () => {
    const { user } = useAuth();

    // Filters
    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [searchQuery, setSearchQuery] = useState('');

    // Data
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchTableData = useCallback(async () => {
        if (!user) return;
        try {
            const userId = String(user);
            const params = {
                user_id: userId,
                limit: 100, // Fetch up to 100 for the data table view
                search: searchQuery,
            };

            // Apply date filters
            params.start_date = new Date(selectedYear, selectedMonth - 1, 1).toISOString();
            params.end_date = new Date(selectedYear, selectedMonth, 0, 23, 59, 59, 999).toISOString();

            const res = await api.get('/api/transactions', { params });
            const responseData = res.data.data || res.data;
            const fetched = Array.isArray(responseData.transactions) ? responseData.transactions : [];
            setTransactions(fetched);

        } catch (error) {
            console.error("[Data Table Error]:", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, selectedMonth, selectedYear, searchQuery]);

    useEffect(() => {
        setLoading(true);
        // Debounce search
        const timeoutId = setTimeout(() => {
            fetchTableData();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchTableData, searchQuery]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchTableData();
    };

    const formatDate = (isoString) => {
        const d = new Date(isoString);
        return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    };

    return (
        <SafeAreaView style={styles.container}>

            {/* Premium Hero Header */}
            <View style={styles.heroSection}>
                <View style={styles.headerTopRow}>
                    <Text style={styles.heroTitle}>Transaction Data</Text>
                    <MaterialIcons name="table-rows" size={28} color="#D4AF37" />
                </View>

                {/* Text Filter (Floating Search Bar) */}
                <View style={styles.searchContainer}>
                    <MaterialIcons name="search" size={20} color={COLORS.textMuted} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search description or category..."
                        placeholderTextColor={COLORS.textMuted}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <MaterialIcons name="close" size={20} color={COLORS.textMuted} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* Filters Section */}
            <View style={styles.filterSection}>
                <View style={styles.premiumYearRow}>
                    <MaterialIcons name="calendar-today" size={18} color={COLORS.primary} style={{ marginRight: 8 }} />
                    <TouchableOpacity onPress={() => setSelectedYear(y => y - 1)} style={styles.yearArrow}>
                        <MaterialIcons name="chevron-left" size={24} color={COLORS.textMuted} />
                    </TouchableOpacity>
                    <Text style={styles.yearText}>{selectedYear}</Text>
                    <TouchableOpacity onPress={() => setSelectedYear(y => y + 1)} style={styles.yearArrow}>
                        <MaterialIcons name="chevron-right" size={24} color={COLORS.textMuted} />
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

            {/* Data Table */}
            <View style={styles.tableContainer}>
                {/* Table Header Row */}
                <View style={styles.tableHeader}>
                    <Text style={[styles.th, { flex: 0.5 }]}>Date</Text>
                    <Text style={[styles.th, { flex: 1.2 }]}>Description</Text>
                    <Text style={[styles.th, { flex: 1 }]}>Category</Text>
                    <Text style={[styles.th, { flex: 0.8, textAlign: 'right' }]}>Amount</Text>
                </View>

                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
                ) : (
                    <ScrollView
                        contentContainerStyle={styles.tableBody}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
                    >
                        {transactions.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No data found for this period.</Text>
                            </View>
                        ) : (
                            transactions.map((item, index) => {
                                const isIncome = item.amount >= 0;
                                return (
                                    <View key={item.id || index} style={styles.tableRowWrapper}>
                                        <View style={[styles.tableRow, index % 2 === 0 ? styles.rowEven : styles.rowOdd]}>
                                            <Text style={[styles.td, { flex: 0.5 }]} numberOfLines={1}>{formatDate(item.date)}</Text>
                                            <Text style={[styles.td, { flex: 1.2 }]} numberOfLines={1}>{item.description}</Text>
                                            <Text style={[styles.tdMuted, { flex: 1 }]} numberOfLines={1}>{item.category}</Text>
                                            <Text style={[styles.tdAmount, { flex: 0.8, color: isIncome ? COLORS.success : COLORS.danger }, isIncome && { fontWeight: 'bold' }]} numberOfLines={1}>
                                                {isIncome ? '+' : '-'}₹{Math.abs(item.amount)}
                                            </Text>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </ScrollView>
                )}
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    // Premium Hero Styles
    heroSection: {
        paddingTop: SPACING.xl,
        paddingBottom: SPACING.lg,
        paddingHorizontal: SPACING.lg,
        backgroundColor: '#1A362B', // Premium dark green
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        elevation: 10,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 15,
        zIndex: 10,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.lg,
    },
    heroTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: 'white',
        letterSpacing: -0.5,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderRadius: 12,
        paddingHorizontal: SPACING.md,
        paddingVertical: 10,
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 5,
    },
    searchInput: {
        flex: 1,
        marginLeft: 8,
        fontSize: 15,
        color: COLORS.text,
    },

    // Filters Section
    filterSection: {
        paddingHorizontal: SPACING.lg,
        paddingTop: SPACING.lg,
        paddingBottom: SPACING.sm,
        backgroundColor: COLORS.background,
    },
    yearRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.card,
        borderRadius: 20,
        paddingHorizontal: 15,
        paddingVertical: 5,
        alignSelf: 'center',
        marginBottom: SPACING.md,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
    },
    premiumYearRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(78, 122, 94, 0.08)', // Tinted background
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 8,
        alignSelf: 'center',
        marginBottom: SPACING.md,
        borderWidth: 1,
        borderColor: 'rgba(78, 122, 94, 0.15)',
    },
    yearArrow: {
        padding: 4,
    },
    yearText: {
        fontSize: 18, // Slightly larger
        fontWeight: '800', // Bolder
        color: COLORS.text,
        marginHorizontal: 16,
        letterSpacing: 1,
    },
    monthScroll: {
        maxHeight: 45,
    },
    monthScrollContent: {
        alignItems: 'center',
        paddingRight: SPACING.xl,
    },
    monthChip: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 20,
        marginRight: 10,
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
        elevation: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
    },
    activeMonthChip: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
        elevation: 3,
    },
    monthText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    activeMonthText: {
        color: 'white',
        fontWeight: 'bold',
    },

    // Table Styles
    tableContainer: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    tableHeader: {
        flexDirection: 'row',
        paddingVertical: 12,
        paddingHorizontal: SPACING.md,
        backgroundColor: '#1A362B', // Premium top header
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    th: {
        color: 'rgba(255,255,255,0.9)',
        fontWeight: 'bold',
        fontSize: 12,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    tableBody: {
        paddingBottom: SPACING.xxl * 2,
        paddingTop: SPACING.xs,
        paddingHorizontal: SPACING.xs,
    },
    tableRowWrapper: {
        paddingHorizontal: SPACING.sm,
        marginBottom: 2,
    },
    tableRow: {
        flexDirection: 'row',
        paddingVertical: 16,
        paddingHorizontal: SPACING.md,
        alignItems: 'center',
        borderRadius: 8,
    },
    rowEven: {
        backgroundColor: COLORS.card,
    },
    rowOdd: {
        backgroundColor: 'rgba(255,255,255,0.4)',
    },
    td: {
        fontSize: 13,
        color: COLORS.text,
        fontWeight: '600',
    },
    tdMuted: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    tdAmount: {
        fontSize: 14,
        textAlign: 'right',
        fontVariant: ['tabular-nums'],
    },
    emptyContainer: {
        padding: 40,
        alignItems: 'center',
    },
    emptyText: {
        color: COLORS.textMuted,
        fontStyle: 'italic',
    }
});

export default ReportsScreen;
