import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    ScrollView,
    ActivityIndicator,
    TouchableOpacity,
    RefreshControl,
    TextInput,
    Alert,
    Dimensions
} from 'react-native';
import { SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons, FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as SecureStore from 'expo-secure-store';
import Skeleton from '../components/Skeleton';

const { width } = Dimensions.get('window');

const CATEGORY_ICONS = {
    'housing': { icon: 'home-outline', color: '#3B82F6', bg: '#DBEAFE' },
    'housing/rent': { icon: 'home-city-outline', color: '#3B82F6', bg: '#DBEAFE' },
    'home': { icon: 'home-outline', color: '#3B82F6', bg: '#DBEAFE' },
    'food & dining': { icon: 'food-fork-drink', color: '#F59E0B', bg: '#FEF3C7' },
    'groceries': { icon: 'cart-outline', color: '#84CC16', bg: '#ECFCCB' },
    'transportation': { icon: 'car-outline', color: '#8B5CF6', bg: '#EDE9FE' },
    'fuel': { icon: 'gas-station', color: '#F43F5E', bg: '#FFE4E6' },
    'travel': { icon: 'airplane', color: '#F97316', bg: '#FFEDD5' },
    'utilities': { icon: 'lightning-bolt-outline', color: '#0284C7', bg: '#E0F2FE' },
    'bills & utilities': { icon: 'receipt', color: '#0284C7', bg: '#E0F2FE' },
    'entertainment': { icon: 'movie-outline', color: '#EC4899', bg: '#FCE7F3' },
    'shopping': { icon: 'shopping-outline', color: '#14B8A6', bg: '#CCFBF1' },
    'health': { icon: 'hospital-box-outline', color: '#10B981', bg: '#D1FAE5' },
    'healthcare': { icon: 'hospital-box-outline', color: '#10B981', bg: '#D1FAE5' },
    'education': { icon: 'school-outline', color: '#EAB308', bg: '#FEF9C3' },
    'income': { icon: 'cash-multiple', color: '#22C55E', bg: '#E6F8F0' },
    'default': { icon: 'dots-horizontal', color: '#6B7280', bg: '#F3F4F6' }
};

const getCategoryIcon = (catName) => {
    const key = (catName || '').toLowerCase();
    for (const [k, v] of Object.entries(CATEGORY_ICONS)) {
        if (key.includes(k) || k.includes(key)) return v;
    }
    return CATEGORY_ICONS.default;
};

// Dynamic theme tokens — dark mode aware
const COLORS = {
    primary: '#2ABB8C',
    get primaryLight() { return global.isDarkMode ? 'rgba(42,187,140,0.12)' : '#E6F8F0'; },
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
    get rowOddBg() { return global.isDarkMode ? 'rgba(42,187,140,0.04)' : 'rgba(42,187,140,0.02)'; },
    get rowBorder() { return global.isDarkMode ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)'; },
    success: '#83B692',
    danger: '#E27D60',
    warning: '#F3C969',
};

const ReportsScreen = () => {
    const { user } = useAuth();
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);

    // Core Filter States
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [startDate, setStartDate] = useState(null); // Date object
    const [endDate, setEndDate] = useState(null); // Date object
    const [page, setPage] = useState(1);
    const [limit] = useState(10);
    const [sortBy, setSortBy] = useState('date');
    const [sortOrder, setSortOrder] = useState('desc');

    // UI States
    const [showStartPicker, setShowStartPicker] = useState(false);
    const [showEndPicker, setShowEndPicker] = useState(false);
    const [categories, setCategories] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [exporting, setExporting] = useState(null); // 'csv' or 'excel'

    // Fetch Distinct Categories
    const fetchCategories = useCallback(async () => {
        try {
            const res = await api.get('/api/categories');
            const data = res.data.data || res.data;
            if (Array.isArray(data)) {
                setCategories(data);
            }
        } catch (error) {
            console.error("[Reports] Error fetching categories:", error);
        }
    }, []);

    // Fetch Transactions list based on filters
    const fetchTransactions = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try {
            const userId = String(user);
            const params = {
                user_id: userId,
                page,
                limit,
                search: searchQuery,
                category: selectedCategory,
            };

            if (startDate) {
                params.start_date = startDate.toISOString();
            }
            if (endDate) {
                const endOfDay = new Date(endDate);
                endOfDay.setHours(23, 59, 59, 999);
                params.end_date = endOfDay.toISOString();
            }

            const res = await api.get('/api/transactions', { params });
            const responseData = res.data.data || res.data;

            const fetched = Array.isArray(responseData.transactions) ? responseData.transactions : [];
            const total = typeof responseData.total === 'number' ? responseData.total : fetched.length;

            setTransactions(fetched);
            setTotalCount(total);
        } catch (error) {
            console.error("[Reports] Error fetching transactions:", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, page, limit, searchQuery, selectedCategory, startDate, endDate]);

    // Initial Load & Category Fetch
    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    // Fetch transactions on filter changes
    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchTransactions();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchTransactions]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchTransactions();
    };

    // Client-side Sorting
    const handleSort = (key) => {
        if (sortBy === key) {
            setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
        } else {
            setSortBy(key);
            setSortOrder('desc');
        }
    };

    const getSortedTransactions = () => {
        const sorted = [...transactions];
        sorted.sort((a, b) => {
            let valA = a[sortBy];
            let valB = b[sortBy];

            if (sortBy === 'date') {
                valA = new Date(a.date).getTime();
                valB = new Date(b.date).getTime();
            } else if (sortBy === 'description') {
                valA = (a.description || '').toLowerCase();
                valB = (b.description || '').toLowerCase();
            } else if (sortBy === 'amount') {
                valA = a.amount;
                valB = b.amount;
            }

            if (valA === valB) return 0;
            if (sortOrder === 'asc') {
                return valA > valB ? 1 : -1;
            } else {
                return valA < valB ? 1 : -1;
            }
        });
        return sorted;
    };

    // Export Handlers
    const getAuthHeaders = async () => {
        const token = await SecureStore.getItemAsync('accessToken');
        return token ? { Authorization: `Bearer ${token}` } : {};
    };

    const handleExport = async (type) => {
        try {
            setExporting(type);
            const headers = await getAuthHeaders();
            const dateStr = new Date().toISOString().split('T')[0];

            let endpoint = '';
            let filename = '';
            let mimeType = '';
            let uti = '';

            if (type === 'csv') {
                endpoint = '/export-transactions';
                if (startDate || endDate) {
                    endpoint += '?';
                    if (startDate) endpoint += `start_date=${startDate.toISOString()}&`;
                    if (endDate) endpoint += `end_date=${endDate.toISOString()}`;
                }
                filename = `Transactions_Report_${dateStr}.csv`;
                mimeType = 'text/csv';
                uti = 'public.comma-separated-values-text';
            } else {
                endpoint = '/export-excel';
                filename = `Paisaatracker_Premium_Dashboard_${dateStr}.xlsx`;
                mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                uti = 'com.microsoft.excel.xls';
            }

            const url = `${api.defaults.baseURL}/api${endpoint}`;
            const fileUri = `${FileSystem.documentDirectory}${filename}`;

            console.log(`[Export] Requesting ${type} from ${url}`);
            const downloadRes = await FileSystem.downloadAsync(url, fileUri, { headers });

            if (downloadRes.status === 200) {
                const canShare = await Sharing.isAvailableAsync();
                if (canShare) {
                    await Sharing.shareAsync(downloadRes.uri, {
                        mimeType,
                        dialogTitle: `Export ${filename}`,
                        UTI: uti
                    });
                } else {
                    Alert.alert("Success", `File saved to device directory.`);
                }
            } else {
                Alert.alert("Export Error", `Failed to generate report. Server returned status code ${downloadRes.status}.`);
            }
        } catch (error) {
            console.error(`[Export] Error exporting ${type}:`, error);
            Alert.alert("Export Failed", "Could not complete the export process.");
        } finally {
            setExporting(null);
        }
    };

    // Pagination Helpers
    const totalPages = Math.ceil(totalCount / limit);
    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setPage(newPage);
        }
    };

    const formatDate = (isoString) => {
        const d = new Date(isoString);
        return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear().toString().slice(-2)}`;
    };

    const handleClearDates = () => {
        setStartDate(null);
        setEndDate(null);
        setPage(1);
    };

    const sortedTransactions = getSortedTransactions();

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.heroSection}>
                <View style={styles.headerTopRow}>
                    <View>
                        <Text style={styles.heroBadge}>📊 DATA REPORTS</Text>
                        <Text style={styles.heroTitle}>Financial Reports</Text>
                        <Text style={styles.heroSubtitle}>Analyze, filter &amp; export with precision.</Text>
                    </View>
                    <View style={styles.heroIconWrap}>
                        <MaterialIcons name="analytics" size={28} color="#2ABB8C" />
                    </View>
                </View>

                {/* Search Input */}
                <View style={styles.searchContainer}>
                    <MaterialIcons name="search" size={20} color={COLORS.textMuted} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search transactions..."
                        placeholderTextColor={COLORS.textMuted}
                        value={searchQuery}
                        onChangeText={(val) => { setSearchQuery(val); setPage(1); }}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => { setSearchQuery(''); setPage(1); }}>
                            <MaterialIcons name="close" size={20} color={COLORS.textMuted} />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Export Buttons */}
                <View style={styles.exportActionsRow}>
                    <TouchableOpacity
                        style={[styles.exportBtn, styles.csvBtn]}
                        onPress={() => handleExport('csv')}
                        disabled={exporting !== null}
                    >
                        {exporting === 'csv' ? (
                            <ActivityIndicator size="small" color={COLORS.primary} />
                        ) : (
                            <Ionicons name="document-text-outline" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                        )}
                        <Text style={styles.csvBtnText}>Export CSV</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.exportBtn, styles.excelBtn]}
                        onPress={() => handleExport('excel')}
                        disabled={exporting !== null}
                    >
                        {exporting === 'excel' ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                            <Ionicons name="grid-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                        )}
                        <Text style={styles.excelBtnText}>Excel Dashboard</Text>
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                {/* Advanced Filters Card */}
                <View style={styles.filterCard}>
                    <Text style={styles.filterTitle}>Category Filter</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catChipsScroll}>
                        <TouchableOpacity
                            style={[styles.catChip, selectedCategory === '' && styles.activeCatChip]}
                            onPress={() => { setSelectedCategory(''); setPage(1); }}
                        >
                            <Text style={[styles.catChipText, selectedCategory === '' && styles.activeCatChipText]}>All Categories</Text>
                        </TouchableOpacity>
                        {categories.map((cat) => (
                            <TouchableOpacity
                                key={cat}
                                style={[styles.catChip, selectedCategory === cat && styles.activeCatChip]}
                                onPress={() => { setSelectedCategory(cat); setPage(1); }}
                            >
                                <Text style={[styles.catChipText, selectedCategory === cat && styles.activeCatChipText]}>{cat}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>

                    <Text style={[styles.filterTitle, { marginTop: SPACING.md }]}>Date Range</Text>
                    <View style={styles.dateRangeContainer}>
                        <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowStartPicker(true)}>
                            <MaterialIcons name="date-range" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                            <Text style={styles.datePickerBtnText}>
                                {startDate ? startDate.toLocaleDateString('en-IN') : 'Start Date'}
                            </Text>
                        </TouchableOpacity>

                        <Text style={styles.dateSeparator}>→</Text>

                        <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowEndPicker(true)}>
                            <MaterialIcons name="date-range" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                            <Text style={styles.datePickerBtnText}>
                                {endDate ? endDate.toLocaleDateString('en-IN') : 'End Date'}
                            </Text>
                        </TouchableOpacity>

                        {(startDate || endDate) && (
                            <TouchableOpacity style={styles.clearDatesBtn} onPress={handleClearDates}>
                                <MaterialIcons name="highlight-off" size={20} color={COLORS.danger} />
                            </TouchableOpacity>
                        )}
                    </View>

                    {showStartPicker && (
                        <DateTimePicker
                            value={startDate || new Date()}
                            mode="date"
                            display="default"
                            onChange={(event, selectedDate) => {
                                setShowStartPicker(false);
                                if (selectedDate) {
                                    setStartDate(selectedDate);
                                    setPage(1);
                                }
                            }}
                        />
                    )}

                    {showEndPicker && (
                        <DateTimePicker
                            value={endDate || new Date()}
                            mode="date"
                            display="default"
                            onChange={(event, selectedDate) => {
                                setShowEndPicker(false);
                                if (selectedDate) {
                                    setEndDate(selectedDate);
                                    setPage(1);
                                }
                            }}
                        />
                    )}
                </View>

                {/* Table Data Card */}
                <View style={styles.tableCard}>
                    {/* Header Columns */}
                    <View style={styles.tableHeaderRow}>
                        <TouchableOpacity style={[styles.thWrap, { flex: 0.8 }]} onPress={() => handleSort('date')}>
                            <Text style={styles.thText}>Date</Text>
                            {sortBy === 'date' && (
                                <MaterialIcons name={sortOrder === 'asc' ? 'arrow-drop-up' : 'arrow-drop-down'} size={16} color={COLORS.primary} />
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity style={[styles.thWrap, { flex: 1.4 }]} onPress={() => handleSort('description')}>
                            <Text style={styles.thText}>Description</Text>
                            {sortBy === 'description' && (
                                <MaterialIcons name={sortOrder === 'asc' ? 'arrow-drop-up' : 'arrow-drop-down'} size={16} color={COLORS.primary} />
                            )}
                        </TouchableOpacity>

                        <View style={[styles.thWrap, { flex: 1 }]}>
                            <Text style={styles.thText}>Category</Text>
                        </View>

                        <TouchableOpacity style={[styles.thWrap, { flex: 0.8, justifyContent: 'flex-end' }]} onPress={() => handleSort('amount')}>
                            <Text style={[styles.thText, { textAlign: 'right' }]}>Amount</Text>
                            {sortBy === 'amount' && (
                                <MaterialIcons name={sortOrder === 'asc' ? 'arrow-drop-up' : 'arrow-drop-down'} size={16} color={COLORS.primary} />
                            )}
                        </TouchableOpacity>
                    </View>

                    {/* Table Body */}
                    {loading && !refreshing ? (
                        <View style={{ paddingHorizontal: SPACING.md, paddingVertical: 4 }}>
                            {[1, 2, 3, 4, 5].map(i => (
                                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.03)' }}>
                                    {/* Date */}
                                    <View style={{ flex: 0.8 }}>
                                        <Skeleton width="70%" height={14} borderRadius={6} />
                                    </View>
                                    {/* Description */}
                                    <View style={{ flex: 1.4 }}>
                                        <Skeleton width="80%" height={14} borderRadius={6} />
                                    </View>
                                    {/* Category */}
                                    <View style={{ flex: 1 }}>
                                        <Skeleton width={75} height={20} borderRadius={8} />
                                    </View>
                                    {/* Amount */}
                                    <View style={{ flex: 0.8, alignItems: 'flex-end' }}>
                                        <Skeleton width="60%" height={14} borderRadius={6} />
                                    </View>
                                </View>
                            ))}
                        </View>
                    ) : sortedTransactions.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <FontAwesome5 name="search" size={24} color={COLORS.textMuted} style={{ marginBottom: 10 }} />
                            <Text style={styles.emptyText}>No transactions found matching your criteria.</Text>
                        </View>
                    ) : (
                        sortedTransactions.map((tx, idx) => {
                            const isIncome = tx.amount >= 0;
                            return (
                                <View key={tx.id || idx} style={[styles.tableRow, idx % 2 === 0 ? styles.rowEven : styles.rowOdd]}>
                                    <Text style={[styles.tdText, { flex: 0.8 }]} numberOfLines={1}>
                                        {formatDate(tx.date)}
                                    </Text>
                                    <Text style={[styles.tdText, { flex: 1.4, fontWeight: '700' }]} numberOfLines={1}>
                                        {tx.description}
                                    </Text>
                                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                                        <View style={[styles.badge, { backgroundColor: getCategoryIcon(tx.category).bg, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8 }]}>
                                            <MaterialCommunityIcons name={getCategoryIcon(tx.category).icon} size={10} color={getCategoryIcon(tx.category).color} style={{ marginRight: 4 }} />
                                            <Text style={[styles.badgeText, { color: getCategoryIcon(tx.category).color, fontSize: 10, fontWeight: '700' }]} numberOfLines={1}>
                                                {tx.category}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={[styles.tdAmount, { flex: 0.8, color: isIncome ? '#10B981' : '#F43F5E' }]}>
                                        {isIncome ? '+' : '-'}₹{Math.abs(tx.amount).toLocaleString('en-IN')}
                                    </Text>
                                </View>
                            );
                        })
                    )}
                </View>

                {/* Pagination Controls */}
                {totalCount > 0 && (
                    <View style={styles.paginationCard}>
                        <Text style={styles.pagInfoText}>
                            Showing <Text style={{ fontWeight: '800' }}>{(page - 1) * limit + 1}</Text> to <Text style={{ fontWeight: '800' }}>{Math.min(page * limit, totalCount)}</Text> of <Text style={{ fontWeight: '800' }}>{totalCount}</Text> records
                        </Text>
                        <View style={styles.pagButtonsRow}>
                            <TouchableOpacity
                                style={[styles.pagBtn, page === 1 && styles.pagBtnDisabled]}
                                onPress={() => handlePageChange(page - 1)}
                                disabled={page === 1}
                            >
                                <MaterialIcons name="chevron-left" size={20} color={page === 1 ? COLORS.textMuted : COLORS.primary} />
                            </TouchableOpacity>

                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (page <= 3) {
                                    pageNum = i + 1;
                                } else if (page >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = page - 2 + i;
                                }

                                return (
                                    <TouchableOpacity
                                        key={pageNum}
                                        style={[styles.pagNumBtn, page === pageNum && styles.pagActiveNumBtn]}
                                        onPress={() => handlePageChange(pageNum)}
                                    >
                                        <Text style={[styles.pagNumText, page === pageNum && styles.pagActiveNumText]}>
                                            {pageNum}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}

                            <TouchableOpacity
                                style={[styles.pagBtn, page === totalPages && styles.pagBtnDisabled]}
                                onPress={() => handlePageChange(page + 1)}
                                disabled={page === totalPages}
                            >
                                <MaterialIcons name="chevron-right" size={20} color={page === totalPages ? COLORS.textMuted : COLORS.primary} />
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    heroSection: {
        paddingTop: SPACING.md,
        paddingBottom: SPACING.lg,
        paddingHorizontal: SPACING.lg,
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    heroBadge: {
        fontSize: 9,
        fontWeight: '900',
        color: COLORS.primary,
        letterSpacing: 1.2,
        marginBottom: 4,
    },
    heroIconWrap: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: COLORS.primaryLight,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(42,187,140,0.2)',
    },
    heroTitle: {
        fontSize: 22,
        fontWeight: '900',
        color: COLORS.text,
        letterSpacing: -0.5,
    },
    heroSubtitle: {
        fontSize: 11,
        color: COLORS.textMuted,
        marginTop: 2,
        fontWeight: '500',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.background,
        borderRadius: 14,
        paddingHorizontal: SPACING.md,
        paddingVertical: 10,
        marginBottom: SPACING.md,
        borderWidth: 1.5,
        borderColor: COLORS.border,
    },
    searchInput: {
        flex: 1,
        marginLeft: 8,
        fontSize: 14,
        color: COLORS.text,
        fontWeight: '500',
    },
    exportActionsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    exportBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
    },
    csvBtn: {
        backgroundColor: COLORS.primaryLight,
        borderColor: 'rgba(42, 187, 140, 0.4)',
        borderWidth: 1.5,
    },
    excelBtn: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    csvBtnText: {
        color: COLORS.primary,
        fontSize: 13,
        fontWeight: '800',
    },
    excelBtnText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: 'bold',
    },

    // Filter Card
    filterCard: {
        backgroundColor: COLORS.card,
        margin: SPACING.md,
        borderRadius: 16,
        padding: SPACING.md,
        borderWidth: 1,
        borderColor: COLORS.border,
        elevation: 1,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
    },
    filterTitle: {
        fontSize: 11,
        fontWeight: 'bold',
        textTransform: 'uppercase',
        color: COLORS.textMuted,
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    catChipsScroll: {
        flexDirection: 'row',
    },
    catChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: COLORS.primaryLight,
        borderWidth: 1.5,
        borderColor: 'rgba(42, 187, 140, 0.2)',
        marginRight: 8,
    },
    activeCatChip: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
        elevation: 3,
    },
    catChipText: {
        fontSize: 12,
        fontWeight: '700',
        color: COLORS.primary,
    },
    activeCatChipText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
    },
    dateRangeContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    datePickerBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.primaryLight,
        borderWidth: 1,
        borderColor: 'rgba(42, 187, 140, 0.15)',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        justifyContent: 'center',
    },
    datePickerBtnText: {
        fontSize: 12,
        color: COLORS.primary,
        fontWeight: '600',
    },
    dateSeparator: {
        marginHorizontal: 10,
        color: COLORS.textMuted,
        fontSize: 12,
        fontWeight: 'bold',
    },
    clearDatesBtn: {
        marginLeft: 10,
        padding: 4,
    },

    // Table Card
    tableCard: {
        backgroundColor: COLORS.card,
        marginHorizontal: SPACING.md,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
        elevation: 1,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
    },
    tableHeaderRow: {
        flexDirection: 'row',
        backgroundColor: COLORS.primaryLight,
        borderBottomWidth: 2,
        borderBottomColor: 'rgba(42, 187, 140, 0.2)',
        paddingVertical: 14,
        paddingHorizontal: SPACING.md,
    },
    thWrap: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    thText: {
        color: COLORS.primary,
        fontSize: 10,
        fontWeight: '900',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    tableLoadingWrap: {
        padding: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 10,
        fontSize: 12,
        color: COLORS.textMuted,
        fontWeight: '600',
    },
    emptyWrap: {
        padding: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontStyle: 'italic',
        textAlign: 'center',
    },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.rowBorder,
    },
    rowEven: {
        backgroundColor: COLORS.card,
    },
    rowOdd: {
        backgroundColor: COLORS.rowOddBg,
    },
    tdText: {
        fontSize: 12,
        color: COLORS.text,
        paddingRight: 4,
    },
    tdAmount: {
        fontSize: 13,
        fontWeight: 'bold',
        textAlign: 'right',
    },
    badge: {
        alignSelf: 'flex-start',
        backgroundColor: COLORS.primaryLight,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeText: {
        fontSize: 10,
        color: COLORS.primary,
        fontWeight: '700',
    },

    // Pagination
    paginationCard: {
        backgroundColor: COLORS.card,
        margin: SPACING.md,
        borderRadius: 16,
        padding: SPACING.md,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
        elevation: 1,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        marginBottom: SPACING.xxl,
    },
    pagInfoText: {
        fontSize: 12,
        color: COLORS.textMuted,
        marginBottom: 12,
    },
    pagButtonsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    pagBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: COLORS.primaryLight,
        justifyContent: 'center',
        alignItems: 'center',
    },
    pagBtnDisabled: {
        backgroundColor: 'transparent',
    },
    pagNumBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    pagActiveNumBtn: {
        backgroundColor: COLORS.primary,
    },
    pagNumText: {
        fontSize: 12,
        color: COLORS.text,
        fontWeight: '600',
    },
    pagActiveNumText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
    },
});

export default ReportsScreen;
