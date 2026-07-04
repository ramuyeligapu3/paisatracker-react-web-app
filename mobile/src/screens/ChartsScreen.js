import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Dimensions, RefreshControl, TouchableOpacity, FlatList, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { G, Path, Circle, Text as SvgText, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import ChartsSkeleton from '../components/ChartsSkeleton';

const { width } = Dimensions.get('window');

// Theme Colors from design and app matching
const COLORS = {
    primary: '#2ABB8C',
    primaryLight: '#E6F8F0',
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F8FBFF'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#111827'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#6B7280'; },
    get border() { return global.isDarkMode ? '#323E37' : '#F3F4F6'; },
    // Category colors
    housing: '#3B82F6', // Blue
    food: '#F59E0B',    // Orange
    transport: '#EF4444', // Red
    others: '#10B981',    // Green
};

const CHART_COLORS = [
    COLORS.housing, COLORS.food, COLORS.transport, COLORS.others,
    '#8B5CF6', '#EC4899', '#14B8A6', '#F43F5E', '#84CC16', '#06B6D4', '#EAB308'
];

const TIME_FILTERS = ['Day', 'Week', 'Month', 'Year'];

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
    'income': { icon: 'cash-multiple', color: '#6366F1', bg: '#E0E7FF' },
    'default': { icon: 'dots-horizontal', color: COLORS.textMuted, bg: '#F3F4F6' }
};

const getCategoryIcon = (catName) => {
    const key = catName.toLowerCase();
    for (const [k, v] of Object.entries(CATEGORY_ICONS)) {
        if (key.includes(k) || k.includes(key)) return v;
    }
    return CATEGORY_ICONS.default;
};

const getDayName = (dateString, isDateObj = false) => {
    const d = isDateObj ? dateString : new Date(dateString);
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[d.getDay()];
};

// Helper to get ISO Monday of a week (1=Mon, 0=Sun)
const getMonday = (date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
};

// Helper to get ISO Week Number
const getISOWeekNumber = (date) => {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return weekNo;
};

// Helper for local timezone YYYY-MM-DD
const getLocalYMD = (d) => {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Helper for parsing YYYY-MM-DD in local timezone
const parseLocalDate = (ymd) => {
    const [y, m, d] = ymd.split('-');
    return new Date(y, m - 1, d);
};

const ChartsScreen = ({ navigation }) => {
    const styles = getStyles();
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [dataUpdating, setDataUpdating] = useState(false);

    // Transactions Detail Modal States
    const [selectedDetailCategory, setSelectedDetailCategory] = useState(null);
    const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);
    const [detailTransactions, setDetailTransactions] = useState([]);
    const [detailTransactionsLoading, setDetailTransactionsLoading] = useState(false);

    const fetchCategoryTransactions = async (categoryName) => {
        if (!user) return;
        try {
            setDetailTransactionsLoading(true);
            const userId = await user;
            const params = {
                user_id: userId,
                category: categoryName,
                limit: 50
            };
            const res = await api.get('/api/transactions', { params });
            const responseData = res.data.data || res.data;
            const txs = Array.isArray(responseData.transactions) ? responseData.transactions : [];
            setDetailTransactions(txs);
        } catch (error) {
            console.error('[Category Details Fetch Error]:', error.message);
        } finally {
            setDetailTransactionsLoading(false);
        }
    };

    const handleCategoryClick = (categoryName) => {
        setSelectedDetailCategory(categoryName);
        setIsDetailModalVisible(true);
        fetchCategoryTransactions(categoryName);
    };

    // UI State
    const [timeFilter, setTimeFilter] = useState('Month');
    const [selectedDate, setSelectedDate] = useState(getLocalYMD(new Date()));

    // Data State
    const [pieData, setPieData] = useState([]);
    const [barData, setBarData] = useState([]);
    const [totalSpent, setTotalSpent] = useState(0);
    const [totalIncome, setTotalIncome] = useState(0);
    const [incomeChange, setIncomeChange] = useState(0);
    const [expenseChange, setExpenseChange] = useState(0);
    const [savingsPercentile, setSavingsPercentile] = useState(100);

    // Enforce default to current period when filter changes
    useEffect(() => {
        const today = new Date();
        const todayStr = getLocalYMD(today);

        if (timeFilter === 'Day') {
            setSelectedDate(todayStr);
        } else if (timeFilter === 'Week') {
            const mon = getLocalYMD(getMonday(today));
            setSelectedDate(mon);
        } else if (timeFilter === 'Month') {
            const first = getLocalYMD(new Date(today.getFullYear(), today.getMonth(), 1));
            setSelectedDate(first);
        } else if (timeFilter === 'Year') {
            const firstOfYear = getLocalYMD(new Date(today.getFullYear(), 0, 1));
            setSelectedDate(firstOfYear);
        }
    }, [timeFilter]);

    const fetchData = useCallback(async (isInitial = false) => {
        try {
            if (isInitial) setLoading(true);
            else setDataUpdating(true);

            const userId = await user;
            if (!userId) { setLoading(false); setDataUpdating(false); return; }

            const params = { time_filter: timeFilter };
            if (timeFilter === 'Day' || timeFilter === 'Week' || timeFilter === 'Month' || timeFilter === 'Year') params.selected_date = selectedDate;

            const res = await api.get(`/api/transactions/charts-data/${userId}`, {
                params: params
            });

            const d = res.data.data;

            const tExpenses = d.totalExpenses || 0;
            const tIncome = d.totalIncome || 0;
            setTotalSpent(tExpenses);
            setTotalIncome(tIncome);
            setIncomeChange(d.incomeChange || 0);
            setExpenseChange(d.expenseChange || 0);
            setSavingsPercentile(d.savingsPercentile ?? 100);

            // Process Pie Data
            let mappedPie = [];
            if (d.pieData && d.pieData.length > 0) {
                d.pieData.forEach((item, index) => {
                    mappedPie.push({
                        name: item.category,
                        value: item.totalAmount,
                        percentage: tExpenses > 0 ? Math.round((item.totalAmount / tExpenses) * 100) : 0,
                        color: getCategoryIcon(item.category).color || CHART_COLORS[index % CHART_COLORS.length]
                    });
                });
            }
            setPieData(mappedPie.filter(p => p.value > 0));

            // Set Bar Data
            const bd = d.barData || [];
            const maxVal = Math.max(...bd.map(item => item.value), 0);

            if (maxVal === 0 && (timeFilter === 'Week' || timeFilter === 'Day')) {
                // Placeholder logic remains same...
                if (timeFilter === 'Day') {
                    const today = new Date();
                    const placeholderData = [];
                    for (let i = -3; i <= 3; i++) {
                        const d = new Date(today);
                        d.setDate(today.getDate() + i);
                        const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
                        placeholderData.push({
                            label: label,
                            value: i === 0 ? 100 : Math.floor(30 + Math.random() * 50),
                            isActive: i === 0
                        });
                    }
                    setBarData(placeholderData);
                } else {
                    setBarData([
                        { label: 'Mon', value: 40, isActive: false },
                        { label: 'Tue', value: 60, isActive: false },
                        { label: 'Wed', value: 40, isActive: false },
                        { label: 'Thu', value: 100, isActive: true },
                        { label: 'Fri', value: 50, isActive: false },
                        { label: 'Sat', value: 20, isActive: false },
                        { label: 'Sun', value: 60, isActive: false },
                    ]);
                }
            } else {
                setBarData(bd);
            }

        } catch (error) {
            console.error('[Stats Error]:', error?.response?.data || error.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setDataUpdating(false);
        }
    }, [user, timeFilter, selectedDate]);

    // Initial load vs updates
    useEffect(() => {
        fetchData(true); // First load always shows skeleton
    }, []);

    // Filter/date changes: soft update (no skeleton)
    useEffect(() => {
        if (!loading) fetchData(false);
    }, [timeFilter]);

    useEffect(() => {
        if (!loading) fetchData(false);
    }, [selectedDate]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchData(false);
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.headerTitle}>Statistics</Text>
                    <TouchableOpacity style={styles.calendarBtn}>
                        <Feather name="calendar" size={18} color={COLORS.text} />
                    </TouchableOpacity>
                </View>
                <ChartsSkeleton />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Statistics</Text>
                <TouchableOpacity style={styles.calendarBtn}>
                    <Feather name="calendar" size={18} color={COLORS.text} />
                </TouchableOpacity>
            </View>

            {/* Wrap content in a View so we can overlay a spinner during soft updates */}
            <View style={{ flex: 1 }}>
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
                    showsVerticalScrollIndicator={false}
                    scrollEnabled={!dataUpdating}
                >
                    {/* Dim content while updating */}
                    <View style={{ opacity: dataUpdating ? 0.35 : 1 }}>
                        <DateFilter timeFilter={timeFilter} setTimeFilter={setTimeFilter} />

                        <NetSavingsCard
                            timeFilter={timeFilter}
                            selectedDate={selectedDate}
                            totalIncome={totalIncome}
                            totalSpent={totalSpent}
                            savingsPercentile={savingsPercentile}
                            incomeChange={incomeChange}
                            expenseChange={expenseChange}
                        />

                        <WeeklyBarChart
                            timeFilter={timeFilter}
                            selectedDate={selectedDate}
                            setSelectedDate={setSelectedDate}
                            totalSpent={totalSpent}
                            expenseChange={expenseChange}
                            barData={barData}
                        />

                        <CategoryDonutAndList
                            pieData={pieData}
                            totalSpent={totalSpent}
                            navigation={navigation}
                            timeFilter={timeFilter}
                            selectedDate={selectedDate}
                        />

                        <HighlightsCard
                            totalIncome={totalIncome}
                            totalSpent={totalSpent}
                            incomeChange={incomeChange}
                            expenseChange={expenseChange}
                            pieData={pieData}
                            timeFilter={timeFilter}
                            savingsPercentile={savingsPercentile}
                        />
                    </View>
                </ScrollView>

                {/* Centred spinner overlay during filter/date changes */}
                {dataUpdating && (
                    <View style={{
                        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                        justifyContent: 'center', alignItems: 'center', pointerEvents: 'none'
                    }}>
                        <View style={{
                            backgroundColor: COLORS.card,
                            borderRadius: 16,
                            padding: 16,
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: 4 },
                            shadowOpacity: 0.08,
                            shadowRadius: 12,
                            elevation: 6,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10
                        }}>
                            <ActivityIndicator size="small" color={COLORS.primary} />
                            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontWeight: '600' }}>Updating...</Text>
                        </View>
                    </View>
                )}
            </View>

            {/* Category Transaction Details Bottom-Sheet Modal */}
            <Modal
                visible={isDetailModalVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setIsDetailModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        {/* Drag Handle Indicator */}
                        <View style={styles.dragHandle} />

                        {/* Modal Header */}
                        <View style={styles.modalHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <View style={[styles.modalCatIconBg, { backgroundColor: getCategoryIcon(selectedDetailCategory || '').bg }]}>
                                    <MaterialCommunityIcons 
                                        name={getCategoryIcon(selectedDetailCategory || '').icon} 
                                        size={22} 
                                        color={getCategoryIcon(selectedDetailCategory || '').color} 
                                    />
                                </View>
                                <View style={{ marginLeft: 12 }}>
                                    <Text style={styles.modalTitle}>{selectedDetailCategory || 'Category'} Details</Text>
                                    <Text style={styles.modalSubtitle}>Audit trails for current period</Text>
                                </View>
                            </View>
                            <TouchableOpacity 
                                onPress={() => setIsDetailModalVisible(false)}
                                style={styles.modalCloseBtn}
                            >
                                <Feather name="x" size={20} color={COLORS.text} />
                            </TouchableOpacity>
                        </View>

                        {/* Transactions List */}
                        {detailTransactionsLoading ? (
                            <View style={styles.modalLoadingContainer}>
                                <ActivityIndicator size="large" color={COLORS.primary} />
                                <Text style={styles.modalLoadingText}>Analyzing audit logs...</Text>
                            </View>
                        ) : detailTransactions.length === 0 ? (
                            <View style={styles.modalEmptyContainer}>
                                <Feather name="file-text" size={48} color={COLORS.textMuted} style={{ marginBottom: 12 }} />
                                <Text style={styles.modalEmptyText}>No transactions found for this category.</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={detailTransactions}
                                keyExtractor={(item, index) => `${item.id}-${index}`}
                                contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
                                showsVerticalScrollIndicator={false}
                                renderItem={({ item }) => {
                                    const isIncome = item.type === 'income' || item.amount > 0;
                                    const absAmount = Math.abs(item.amount || 0);
                                    return (
                                        <View style={styles.modalTxCard}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.modalTxTitle} numberOfLines={1}>
                                                    {item.title || item.description || 'Transaction'}
                                                </Text>
                                                <Text style={styles.modalTxDate}>
                                                    {new Date(item.date).toLocaleDateString('en-IN', { 
                                                        month: 'short', 
                                                        day: 'numeric',
                                                        year: 'numeric'
                                                    })}
                                                </Text>
                                            </View>
                                            <Text style={[styles.modalTxAmount, { color: isIncome ? '#10B981' : COLORS.text }]}>
                                                {isIncome ? '+' : '-'}₹{absAmount.toLocaleString('en-IN')}
                                            </Text>
                                        </View>
                                    );
                                }}
                            />
                        )}
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

// --- Sub-Components ---

const DateFilter = ({ timeFilter, setTimeFilter }) => {
    const styles = getStyles();
    return (
        <View style={styles.filterContainer}>
            {TIME_FILTERS.map(filter => (
                <TouchableOpacity
                    key={filter}
                    style={[styles.filterBtn, timeFilter === filter && styles.filterBtnActive]}
                    onPress={() => setTimeFilter(filter)}
                >
                    <Text style={[styles.filterText, timeFilter === filter && styles.filterTextActive]}>
                        {filter}
                    </Text>
                </TouchableOpacity>
            ))}
        </View>
    );
};

const NetSavingsCard = ({ timeFilter, selectedDate, totalIncome, totalSpent, savingsPercentile, incomeChange, expenseChange }) => {
    const styles = getStyles();
    const netSavings = totalIncome - totalSpent;
    const formattedSavings = netSavings >= 0 ? `₹${netSavings.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-₹${Math.abs(netSavings).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const incChangeStr = incomeChange >= 0 ? `+${incomeChange}%` : `${incomeChange}%`;
    const expChangeStr = expenseChange >= 0 ? `+${expenseChange}%` : `${expenseChange}%`;

    const getWeekRangeLabel = (date) => {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        const options = { month: 'short', day: 'numeric' };
        return `${monday.toLocaleDateString(undefined, options)} - ${sunday.toLocaleDateString(undefined, options)}`;
    };

    let titleLabel = `Net Savings this ${timeFilter.toLowerCase()}`;
    if (timeFilter === 'Day') {
        titleLabel = `Net Savings on ${new Date(selectedDate).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}`;
    } else if (timeFilter === 'Week') {
        titleLabel = `Net Savings on ${getWeekRangeLabel(selectedDate)}`;
    } else if (timeFilter === 'Month') {
        const d = new Date(selectedDate);
        titleLabel = `Net Savings in ${d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
    } else if (timeFilter === 'Year') {
        const d = new Date(selectedDate);
        titleLabel = `Net Savings in ${d.getFullYear()}`;
    }

    return (
        <View style={styles.savingsCard}>
            <Text style={styles.savingsTitleText}>{titleLabel}</Text>
            <View style={styles.savingsAmountRow}>
                <Text style={styles.savingsAmountText}>{formattedSavings}</Text>
                <View style={[styles.savingsBadge, { backgroundColor: global.isDarkMode ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5' }]}>
                    <Feather name="arrow-up-right" size={12} color="#10B981" style={{ marginRight: 4 }} />
                    <Text style={styles.savingsBadgeText}>Better than {savingsPercentile}% of {timeFilter.toLowerCase() === 'day' ? 'days' : timeFilter.toLowerCase() + 's'}</Text>
                </View>
            </View>

            <View style={styles.savingsSplitRow}>
                <View style={[styles.savingsSplitBox, { backgroundColor: global.isDarkMode ? 'rgba(42, 187, 140, 0.15)' : '#F2FAF7' }]}>
                    <Text style={styles.splitBoxTitle}>Total Income</Text>
                    <Text style={styles.splitBoxAmount}>₹{totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    <Text style={incomeChange >= 0 ? styles.splitBoxSubtextPositive : styles.splitBoxSubtextNegative}>{incChangeStr} vs last {timeFilter.toLowerCase()}</Text>
                </View>
                <View style={[styles.savingsSplitBox, { backgroundColor: global.isDarkMode ? 'rgba(239, 68, 68, 0.15)' : '#FFF9F9' }]}>
                    <Text style={styles.splitBoxTitle}>Total Expenses</Text>
                    <Text style={styles.splitBoxAmount}>₹{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    <Text style={expenseChange >= 0 ? styles.splitBoxSubtextPositive : styles.splitBoxSubtextNegative}>{expChangeStr} vs last {timeFilter.toLowerCase()}</Text>
                </View>
            </View>
        </View>
    );
};

const WeeklyBarChart = ({ timeFilter, selectedDate, setSelectedDate, totalSpent, expenseChange, barData }) => {
    const styles = getStyles();
    const chartHeight = 150;
    const flatListRef = useRef(null);
    const hasInitialScrolled = useRef(false);
    const isUserScrolling = useRef(false);
    const lastSetDateFromUserScroll = useRef(null);
    const currentScrollX = useRef(0);
    const [localActiveIdx, setLocalActiveIdx] = useState(0);
    const [isMoreLoading, setIsMoreLoading] = useState(false);

    // Slot-based design: 7 visible slots
    const visibleSlots = 7;
    const paddingInternal = 15;
    const containerWidth = width - 40 - (2 * paddingInternal);
    const barWidth = containerWidth / visibleSlots;
    const barSpacing = barWidth;

    // Data State
    const [data, setData] = useState([]);
    const [page, setPage] = useState(0);

    // Initial Load - Page 0 (Current + 14 historical items)
    useEffect(() => {
        if (timeFilter !== 'Day' && timeFilter !== 'Week' && timeFilter !== 'Month' && timeFilter !== 'Year') {
            setData([]); // Clear before new load
            setPage(0);
            hasInitialScrolled.current = false;
            lastSetDateFromUserScroll.current = null;
            return;
        }
        setData([]); // Clear before new load
        setPage(0);
        hasInitialScrolled.current = false;
        loadItems(0, timeFilter);
    }, [timeFilter]);

    const loadItems = (pageIndex, filter) => {
        const pageSize = 15;
        const newData = [];
        const today = new Date();

        if (filter === 'Day') {
            for (let i = pageIndex * pageSize; i < (pageIndex + 1) * pageSize; i++) {
                const d = new Date(today);
                d.setDate(today.getDate() - i);
                const localStr = getLocalYMD(d);
                newData.push({
                    label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
                    value: 40 + Math.random() * 60,
                    date: localStr,
                    id: localStr
                });
            }
        } else if (filter === 'Week') {
            const currentMonday = getMonday(today);
            for (let i = pageIndex * pageSize; i < (pageIndex + 1) * pageSize; i++) {
                const d = new Date(currentMonday);
                d.setDate(currentMonday.getDate() - (i * 7));
                const weekNum = getISOWeekNumber(d);
                const localStr = getLocalYMD(d);
                newData.push({
                    label: `W${weekNum}`,
                    value: 40 + Math.random() * 60,
                    date: localStr,
                    id: `week-${i}-${localStr}`
                });
            }
        } else if (filter === 'Month') {
            const firstOfCurrentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
            for (let i = pageIndex * pageSize; i < (pageIndex + 1) * pageSize; i++) {
                const d = new Date(firstOfCurrentMonth);
                d.setMonth(firstOfCurrentMonth.getMonth() - i);
                const monthName = d.toLocaleDateString(undefined, { month: 'short' });
                const yearShort = d.getFullYear().toString().slice(-2);
                const localStr = getLocalYMD(d);
                newData.push({
                    label: `${monthName} '${yearShort}`,
                    value: 40 + Math.random() * 60,
                    date: localStr,
                    id: `month-${i}-${localStr}`
                });
            }
        } else if (filter === 'Year') {
            const firstOfCurrentYear = new Date(today.getFullYear(), 0, 1);
            for (let i = pageIndex * pageSize; i < (pageIndex + 1) * pageSize; i++) {
                const d = new Date(firstOfCurrentYear);
                d.setFullYear(firstOfCurrentYear.getFullYear() - i);
                if (d.getFullYear() < 2024) break;

                const yearStr = d.getFullYear().toString();
                const localStr = getLocalYMD(d);
                newData.push({
                    label: yearStr,
                    value: 40 + Math.random() * 60,
                    date: localStr,
                    id: `year-${i}-${localStr}`
                });
            }
        }

        if (pageIndex === 0) {
            setData(newData);
        } else {
            setData(prev => [...prev, ...newData]);
        }
        setIsMoreLoading(false);
    };

    const handleLoadMore = () => {
        if (isMoreLoading || (timeFilter !== 'Day' && timeFilter !== 'Week' && timeFilter !== 'Month' && timeFilter !== 'Year')) return;
        setIsMoreLoading(true);
        const nextPage = page + 1;
        setPage(nextPage);
        loadItems(nextPage, timeFilter);
    };

    // Sync local bar values with real data from backend
    useEffect(() => {
        if (data.length > 0 && barData && barData.length > 0) {
            setData(prevData => {
                const newData = [...prevData];
                let changed = false;

                // Unified match by date for Day, Week, and Month
                barData.forEach(item => {
                    const idx = newData.findIndex(d => d.date === item.date);
                    if (idx !== -1) {
                        // Find the maximum value in the currently loaded bar chart data to scale proportionately
                        const maxBarValue = Math.max(...barData.map(d => d.value), 1);
                        const val = Math.min(100, (item.value / maxBarValue) * 85 + 15);

                        if (Math.abs(newData[idx].value - val) > 1) {
                            newData[idx] = { ...newData[idx], value: val };
                            changed = true;
                        }
                    }
                });

                return changed ? newData : prevData;
            });
        }
    }, [barData, totalSpent, timeFilter]);

    // Sync chart scroll with selectedDate when changed from outside
    useEffect(() => {
        if (data.length > 0 && (timeFilter === 'Day' || timeFilter === 'Week' || timeFilter === 'Month' || timeFilter === 'Year')) {
            let activeIndex = -1;
            if (timeFilter === 'Day') {
                activeIndex = data.findIndex(d => d.date === selectedDate);
            } else if (timeFilter === 'Week') {
                const mondayOfSelected = getLocalYMD(getMonday(parseLocalDate(selectedDate)));
                activeIndex = data.findIndex(d => d.date === mondayOfSelected);
            } else if (timeFilter === 'Month') {
                const d = parseLocalDate(selectedDate);
                const firstOfSelected = getLocalYMD(new Date(d.getFullYear(), d.getMonth(), 1));
                activeIndex = data.findIndex(d => d.date === firstOfSelected);
            } else if (timeFilter === 'Year') {
                const d = parseLocalDate(selectedDate);
                const firstOfSelected = getLocalYMD(new Date(d.getFullYear(), 0, 1));
                activeIndex = data.findIndex(d => d.date === firstOfSelected);
            }

            if (activeIndex !== -1) {
                setLocalActiveIdx(activeIndex);

                const isAlreadyCentered = lastSetDateFromUserScroll.current === selectedDate;
                const targetOffset = activeIndex * barSpacing;
                const isCloseEnough = Math.abs(currentScrollX.current - targetOffset) < 1; // Tighter tolerance

                // If it's already centered or close enough, don't trigger another scroll
                if (!isUserScrolling.current && !isAlreadyCentered && !isCloseEnough && flatListRef.current) {
                    const delay = !hasInitialScrolled.current ? 100 : 0;

                    setTimeout(() => {
                        flatListRef.current?.scrollToOffset({
                            offset: targetOffset,
                            animated: false
                        });
                        hasInitialScrolled.current = true;
                    }, delay);
                } else if (!hasInitialScrolled.current) {
                    hasInitialScrolled.current = true;
                }
            }
        }
    }, [data, selectedDate, timeFilter, barSpacing]);

    const handleScroll = (event) => {
        if (timeFilter !== 'Day' && timeFilter !== 'Week' && timeFilter !== 'Month' && timeFilter !== 'Year') return;
        const scrollX = event.nativeEvent.contentOffset.x;
        currentScrollX.current = scrollX;
        const index = Math.round(scrollX / barSpacing);

        if (index !== localActiveIdx && index >= 0 && index < data.length) {
            setLocalActiveIdx(index);
        }
    };

    const handleScrollBegin = () => {
        isUserScrolling.current = true;
    };

    const handleScrollEndDrag = (event) => {
        // If there's no momentum, reset scrolling flag and sync state
        // Otherwise, wait for onMomentumScrollEnd
        if (event.nativeEvent.velocity?.x === 0) {
            isUserScrolling.current = false;
            handleMomentumScrollEnd(event);
        }
    };

    const handleMomentumScrollEnd = (event) => {
        isUserScrolling.current = false;
        if (timeFilter !== 'Day' && timeFilter !== 'Week' && timeFilter !== 'Month' && timeFilter !== 'Year') return;
        const scrollX = event.nativeEvent.contentOffset.x;
        currentScrollX.current = scrollX;
        const index = Math.round(scrollX / barSpacing);
        const selected = data[index];
        if (selected && selected.date !== selectedDate) {
            lastSetDateFromUserScroll.current = selected.date;
            setSelectedDate(selected.date);
        }
    };

    // Tracking the centered item
    const onViewableItemsChanged = useRef(({ viewableItems }) => {
        // Reserved for future use if needed for more complex tracking
    }).current;

    const renderBar = ({ item, index }) => {
        const isActive = index === localActiveIdx;
        const barValue = Math.max(12, (item.value / 100) * chartHeight); // Minimum height for capsule lookup

        return (
            <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setSelectedDate(item.date)}
                style={[styles.barContainer, { width: barSpacing }]}
            >
                <View style={styles.barWrapper}>
                    <View style={[
                        styles.barFill,
                        {
                            height: barValue,
                            backgroundColor: isActive ? COLORS.primary : COLORS.primaryLight,
                            width: barWidth * 0.45,
                            borderRadius: 12
                        }
                    ]} />
                </View>
                <Text style={[
                    styles.barLabel,
                    { color: isActive ? COLORS.primary : COLORS.textMuted, fontWeight: isActive ? '700' : '400' }
                ]}>
                    {item.label}
                </Text>
            </TouchableOpacity>
        );
    };

    if (timeFilter !== 'Day' && timeFilter !== 'Week' && timeFilter !== 'Month' && timeFilter !== 'Year') return null;

    let displayDateName = '';
    let footerDateLabel = '';

    if (timeFilter === 'Day') {
        const isToday = selectedDate === getLocalYMD(new Date());
        displayDateName = isToday ? 'TODAY' : getDayName(parseLocalDate(selectedDate), true).toUpperCase();
        footerDateLabel = parseLocalDate(selectedDate).toLocaleDateString(undefined, {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
        });
    } else if (timeFilter === 'Week') {
        const monday = parseLocalDate(selectedDate);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);

        const weekNum = getISOWeekNumber(monday);

        displayDateName = `WEEK ${weekNum}`;

        const options = { month: 'short', day: 'numeric' };
        footerDateLabel = `${monday.toLocaleDateString(undefined, options)} - ${sunday.toLocaleDateString(undefined, options)}, ${sunday.getFullYear()}`;
    } else if (timeFilter === 'Month') {
        const d = parseLocalDate(selectedDate);
        const monthName = d.toLocaleDateString(undefined, { month: 'long' }).toUpperCase();
        const year = d.getFullYear();

        displayDateName = `${monthName} ${year}`;
        footerDateLabel = `${d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
    } else if (timeFilter === 'Year') {
        const d = parseLocalDate(selectedDate);
        const year = d.getFullYear();

        displayDateName = `${year}`;
        footerDateLabel = `${year}`;
    }


    const trendTitle = timeFilter === 'Day' ? 'DAILY' : timeFilter === 'Week' ? 'WEEKLY' : timeFilter === 'Month' ? 'MONTHLY' : 'YEARLY';

    return (
        <View style={styles.chartCard}>
            <View style={styles.chartHeaderRow}>
                <View>
                    <Text style={styles.chartTitleText}>{trendTitle} SPENDING TREND</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={styles.totalAmountText}>
                            ₹{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Text>
                        <View style={styles.headerDayBadge}>
                            <Text style={styles.headerDayText}>
                                {displayDateName}
                            </Text>
                        </View>
                    </View>
                </View>
                <View style={[styles.trendBadge, { backgroundColor: expenseChange <= 0 ? '#ECFDF5' : '#FEF2F2' }]}>
                    <Feather name={expenseChange <= 0 ? "trending-down" : "trending-up"} size={12} color={expenseChange <= 0 ? "#10B981" : "#EF4444"} />
                    <Text style={[styles.trendBadgeText, { color: expenseChange <= 0 ? "#10B981" : "#EF4444" }]}>
                        {expenseChange > 0 ? '+' : ''}{expenseChange}%
                    </Text>
                </View>
            </View>

            <View style={[styles.carouselContainer, { height: chartHeight + 60, width: containerWidth }]}>
                <FlatList
                    ref={flatListRef}
                    data={data}
                    renderItem={renderBar}
                    keyExtractor={item => item.id}
                    horizontal
                    inverted // index 0 (Today/This week) will be on the right
                    showsHorizontalScrollIndicator={false}
                    snapToInterval={barSpacing}
                    snapToAlignment="start"
                    decelerationRate="fast"
                    onScroll={handleScroll}
                    scrollEventThrottle={16}
                    onScrollBeginDrag={handleScrollBegin}
                    onMomentumScrollEnd={handleMomentumScrollEnd}
                    onScrollEndDrag={handleScrollEndDrag}
                    onEndReached={handleLoadMore}
                    onEndReachedThreshold={0.5}
                    ListHeaderComponent={() => <View style={{ width: barSpacing * 3 }} />} // Padding to center Today/This Week
                    ListFooterComponent={() => (
                        isMoreLoading ? (
                            <View style={{ width: barSpacing, justifyContent: 'center', alignItems: 'center' }}>
                                <ActivityIndicator size="small" color={COLORS.primary} />
                            </View>
                        ) : null
                    )}
                />
            </View>

            <View style={{ alignItems: 'center', marginTop: 12 }}>
                <Text style={{ fontSize: 13, color: COLORS.primary, fontWeight: '700' }}>
                    {footerDateLabel}
                </Text>
            </View>
        </View>
    );
};

const getDateRangeForInterval = (filter, anchorDateStr) => {
    const anchor = new Date(anchorDateStr);
    let start = new Date(anchor);
    let end = new Date(anchor);

    if (filter === 'Day') {
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
    } else if (filter === 'Week') {
        start.setHours(0, 0, 0, 0);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
    } else if (filter === 'Month') {
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);
    } else if (filter === 'Year') {
        start.setMonth(0, 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(start.getFullYear(), 11, 31);
        end.setHours(23, 59, 59, 999);
    }

    return {
        startDate: start.toISOString(),
        endDate: end.toISOString()
    };
};

const CategoryDonutAndList = ({ pieData, totalSpent, navigation, timeFilter, selectedDate }) => {
    const styles = getStyles();
    // Math to compute Donut segments using native react-native-svg
    const radius = 35;
    const strokeWidth = 10;
    const circumference = 2 * Math.PI * radius;
    let accumulatedPercentage = 0;

    return (
        <View style={{ marginBottom: 24 }}>
            <View style={styles.sectionHeaderRow}>
                <View>
                    <Text style={styles.sectionHeader}>Category Breakdown</Text>
                    <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2, fontWeight: '500' }}>Tap category to audit transactions</Text>
                </View>
                <TouchableOpacity><Text style={styles.seeAllText}>See All</Text></TouchableOpacity>
            </View>

            <View style={styles.donutCard}>
                <View style={styles.donutTopSection}>
                    <View style={styles.donutWrapper}>
                        {pieData.length > 0 ? (
                            <View style={{ width: 120, height: 120, justifyContent: 'center', alignItems: 'center' }}>
                                <Svg width={120} height={120} viewBox="0 0 100 100">
                                    <G transform="rotate(-90 50 50)">
                                        <Circle cx="50" cy="50" r={radius} fill="transparent" stroke="#F3F4F6" strokeWidth={strokeWidth} />
                                        {pieData.map((item, index) => {
                                            const strokeDashoffset = circumference - (item.percentage / 100) * circumference;
                                            const rotation = (accumulatedPercentage / 100) * 360;
                                            accumulatedPercentage += item.percentage;
                                            return (
                                                <Circle
                                                    key={`arc-${index}`}
                                                    cx="50"
                                                    cy="50"
                                                    r={radius}
                                                    fill="transparent"
                                                    stroke={item.color}
                                                    strokeWidth={strokeWidth}
                                                    strokeDasharray={circumference}
                                                    strokeDashoffset={strokeDashoffset}
                                                    strokeLinecap="round"
                                                    transform={`rotate(${rotation} 50 50)`}
                                                />
                                            );
                                        })}
                                    </G>
                                </Svg>
                                <View style={{
                                    position: 'absolute',
                                    justifyContent: 'center',
                                    alignItems: 'center'
                                }}>
                                    <Text style={{ fontSize: 9, color: COLORS.textMuted, fontWeight: 'bold' }}>TOTAL</Text>
                                    <Text style={{ fontSize: 13, color: COLORS.text, fontWeight: 'bold', marginTop: 2 }}>
                                        ₹{totalSpent >= 1000 ? (totalSpent / 1000).toFixed(1) + 'k' : totalSpent}
                                    </Text>
                                </View>
                            </View>
                        ) : (
                            <View style={[styles.donutPlaceholder, { width: 120, height: 120, borderRadius: 60 }]} />
                        )}
                    </View>

                    <View style={styles.pieLegendSide}>
                        {pieData.map((item, idx) => (
                            <View key={`leg-${idx}`} style={styles.legendSideItem}>
                                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                                <Text style={styles.legendSideLabel} numberOfLines={1}>{item.name}</Text>
                                <Text style={styles.legendSidePercent}> ({item.percentage}%)</Text>
                            </View>
                        ))}
                    </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.categoryList}>
                    {pieData.map((item, index) => {
                        const iconData = getCategoryIcon(item.name);
                        return (
                            <TouchableOpacity
                                key={`cat-${index}`}
                                style={styles.categoryRow}
                                onPress={() => {
                                    if (navigation) {
                                        const range = getDateRangeForInterval(timeFilter, selectedDate);
                                        let label = '';
                                        const anchor = new Date(selectedDate);
                                        if (timeFilter === 'Day') {
                                            label = anchor.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
                                        } else if (timeFilter === 'Week') {
                                            const next = new Date(anchor);
                                            next.setDate(anchor.getDate() + 6);
                                            label = `${anchor.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${next.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
                                        } else if (timeFilter === 'Month') {
                                            label = anchor.toLocaleDateString(undefined, { year: 'numeric', month: 'long' });
                                        } else if (timeFilter === 'Year') {
                                            label = anchor.toLocaleDateString(undefined, { year: 'numeric' });
                                        }

                                        navigation.navigate('CategoryDetail', { 
                                            category: item.name, 
                                            amount: item.value, 
                                            percentage: item.percentage,
                                            startDate: range.startDate,
                                            endDate: range.endDate,
                                            periodLabel: label
                                        });
                                    }
                                }}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.categoryIconBg, { backgroundColor: iconData.bg }]} >
                                    <MaterialCommunityIcons name={iconData.icon} size={22} color={iconData.color} />
                                </View>
                                <View style={styles.categoryTextInfo}>
                                    <Text style={styles.categoryName}>{item.name}</Text>
                                    <Text style={styles.categorySubtext}>Expenses for {item.name.toLowerCase()}</Text>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <View style={styles.categoryValues}>
                                        <Text style={styles.categoryAmount}>-₹{item.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                        <Text style={styles.categorySubPercent}>{item.percentage}%</Text>
                                    </View>
                                    <Feather name="chevron-right" size={16} color="#CBD5E1" />
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                    {pieData.length === 0 && (
                        <Text style={styles.emptyText}>No expenses logged yet</Text>
                    )}
                </View>
            </View>
        </View>
    );
};

const HighlightsCard = ({ totalIncome, totalSpent, incomeChange, expenseChange, pieData, timeFilter, savingsPercentile }) => {
    const styles = getStyles();
    const netSavings = totalIncome - totalSpent;
    const savingsRate = totalIncome > 0 ? ((netSavings / totalIncome) * 100).toFixed(1) : 0;
    const isSaving = netSavings >= 0;

    // Top spending category
    const topCat = pieData && pieData.length > 0 ? pieData[0] : null;

    // Income trend label
    const incomeTrend = incomeChange > 0 ? `+${incomeChange}% vs last ${timeFilter.toLowerCase()}` : incomeChange < 0 ? `${incomeChange}% vs last ${timeFilter.toLowerCase()}` : 'Same as last period';
    const expenseTrend = expenseChange > 0 ? `+${expenseChange}% vs last ${timeFilter.toLowerCase()}` : expenseChange < 0 ? `${expenseChange}% vs last ${timeFilter.toLowerCase()}` : 'Same as last period';

    const getStreakLabel = () => {
        if (savingsPercentile >= 80) return 'Top saver 🏆';
        if (savingsPercentile >= 60) return 'Great discipline';
        if (savingsPercentile >= 40) return 'On track 👍';
        return 'Room to improve';
    };

    const noData = totalIncome === 0 && totalSpent === 0;

    if (noData) {
        return (
            <View style={styles.chartCard}>
                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeader}>Highlights</Text>
                    <Text style={styles.autoGenText}>Auto-generated</Text>
                </View>
                <Text style={[styles.emptyText, { paddingVertical: 16 }]}>No data available for this period</Text>
            </View>
        );
    }

    return (
        <View style={styles.chartCard}>
            <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeader}>Highlights</Text>
                <Text style={styles.autoGenText}>Auto-generated</Text>
            </View>

            {/* Highlight 1: Savings Rate */}
            <View style={styles.highlightRow}>
                <View style={styles.highlightInfo}>
                    <Text style={styles.highlightTitle}>{isSaving ? 'Savings rate' : 'Over budget'}</Text>
                    <Text style={styles.highlightMain}>
                        {isSaving
                            ? `${savingsRate}% of income saved`
                            : `₹${Math.abs(netSavings).toLocaleString(undefined, { maximumFractionDigits: 0 })} over budget`
                        }
                    </Text>
                </View>
                <View style={[styles.highlightBadge, { backgroundColor: isSaving ? '#ECFDF5' : '#FEF2F2' }]}>
                    <Text style={[styles.highlightBadgeText, { color: isSaving ? '#10B981' : '#EF4444' }]}>
                        {getStreakLabel()}
                    </Text>
                </View>
            </View>

            <View style={styles.dividerLight} />

            {/* Highlight 2: Top Spending Category */}
            {topCat ? (
                <View style={styles.highlightRow}>
                    <View style={styles.highlightInfo}>
                        <Text style={styles.highlightTitle}>Top spending category</Text>
                        <Text style={styles.highlightMain}>
                            {topCat.name}  ·  ₹{topCat.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </Text>
                    </View>
                    <Text style={styles.highlightRightTextPositive}>{topCat.percentage}% of spend</Text>
                </View>
            ) : (
                <View style={styles.highlightRow}>
                    <View style={styles.highlightInfo}>
                        <Text style={styles.highlightTitle}>Top spending category</Text>
                        <Text style={styles.highlightMain}>No expenses this period</Text>
                    </View>
                </View>
            )}

            <View style={styles.dividerLight} />

            {/* Highlight 3: Income vs Expense trend */}
            <View style={styles.highlightRow}>
                <View style={styles.highlightInfo}>
                    <Text style={styles.highlightTitle}>Income trend</Text>
                    <Text style={styles.highlightMain}>{incomeTrend}</Text>
                </View>
                <Text style={[styles.highlightRightTextLink, { color: expenseChange <= 0 ? '#10B981' : '#EF4444' }]}>
                    Spend {expenseTrend}
                </Text>
            </View>
        </View>
    );
};

const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 16,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    calendarBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 100,
    },
    filterContainer: {
        flexDirection: 'row',
        backgroundColor: '#F3F4F6',
        borderRadius: 12,
        padding: 4,
        marginBottom: 20,
        height: 44,
    },
    filterBtn: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 8,
    },
    filterBtnActive: {
        backgroundColor: COLORS.card,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    filterText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    filterTextActive: {
        color: COLORS.text,
        fontWeight: 'bold',
    },
    savingsCard: {
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 20,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    savingsTitleText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textMuted,
        marginBottom: 8,
    },
    savingsAmountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 24,
    },
    savingsAmountText: {
        fontSize: 32,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    savingsBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ECFDF5',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    savingsBadgeText: {
        color: '#10B981',
        fontSize: 10,
        fontWeight: 'bold',
        marginLeft: 4,
    },
    savingsSplitRow: {
        flexDirection: 'row',
        gap: 12,
    },
    savingsSplitBox: {
        flex: 1,
        padding: 16,
        borderRadius: 12,
    },
    splitBoxTitle: {
        fontSize: 11,
        color: COLORS.textMuted,
        marginBottom: 6,
    },
    splitBoxAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
        marginBottom: 4,
    },
    splitBoxSubtextPositive: {
        fontSize: 10,
        color: '#10B981',
        fontWeight: '600',
    },
    splitBoxSubtextNegative: {
        fontSize: 10,
        color: '#EF4444',
        fontWeight: '600',
    },
    chartCard: {
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 20,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    chartHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 20,
    },
    chartTitleText: {
        fontSize: 11,
        fontWeight: '700',
        color: COLORS.textMuted,
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    totalAmountText: {
        fontSize: 26,
        fontWeight: '800',
        color: COLORS.text,
    },
    trendBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    trendBadgeText: {
        fontSize: 11,
        fontWeight: 'bold',
        marginLeft: 4,
    },
    carouselContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
        alignSelf: 'center',
    },
    headerDayBadge: {
        backgroundColor: '#F3F4F6',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        marginLeft: 10,
    },
    headerDayText: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    sectionHeader: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
    },
    seeAllText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.primary,
    },
    donutCard: {
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    donutTopSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 20,
    },
    donutWrapper: {
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1.2,
    },
    donutPlaceholder: {
        backgroundColor: COLORS.border,
        borderWidth: 14,
        borderColor: '#E5E7EB',
    },
    pieLegendSide: {
        flex: 1,
        paddingLeft: 10,
    },
    legendSideItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    legendDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 8,
    },
    legendSideLabel: {
        fontSize: 12,
        color: COLORS.text,
        fontWeight: '500',
        flex: 1,
    },
    legendSidePercent: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    divider: {
        height: 1,
        backgroundColor: COLORS.border,
        marginVertical: 16,
    },
    dividerLight: {
        height: 1,
        backgroundColor: COLORS.border,
        marginVertical: 8,
    },
    categoryList: {
        marginTop: 5,
    },
    categoryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    categoryIconBg: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    categoryTextInfo: {
        flex: 1,
    },
    categoryName: {
        fontSize: 14,
        fontWeight: '700',
        color: COLORS.text,
        marginBottom: 2,
    },
    categorySubtext: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    categoryValues: {
        alignItems: 'flex-end',
    },
    categoryAmount: {
        fontSize: 14,
        fontWeight: '700',
        color: COLORS.text,
        marginBottom: 2,
    },
    categorySubPercent: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    emptyText: {
        textAlign: 'center',
        color: COLORS.textMuted,
        fontStyle: 'italic',
        padding: 20,
    },
    highlightRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
    },
    highlightInfo: {
        flex: 1,
    },
    highlightTitle: {
        fontSize: 12,
        color: COLORS.textMuted,
        marginBottom: 4,
    },
    highlightMain: {
        fontSize: 14,
        fontWeight: '700',
        color: COLORS.text,
    },
    highlightBadge: {
        backgroundColor: '#ECFDF5',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
    },
    highlightBadgeText: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '700',
    },
    highlightRightTextPositive: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '600',
    },
    highlightRightTextLink: {
        color: COLORS.primary,
        fontSize: 12,
        fontWeight: '600',
    },
    autoGenText: {
        fontSize: 11,
        color: COLORS.textMuted,
    },
    // Bar Chart Styles
    barContainer: {
        alignItems: 'center',
        justifyContent: 'flex-end',
        height: '100%',
    },
    barWrapper: {
        flex: 1,
        justifyContent: 'flex-end',
        alignItems: 'center',
        marginBottom: 8,
        backgroundColor: '#F3F4F6', // Subtle track background
        borderRadius: 20,
        width: '45%', // Narrower for professional look
        overflow: 'hidden',
    },
    barFill: {
        width: '100%',
        borderRadius: 20,
    },
    barLabel: {
        fontSize: 10,
        textAlign: 'center',
    },
    // Category Details Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)', // Soft dark overlay
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        maxHeight: '80%',
        minHeight: '50%',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10,
    },
    dragHandle: {
        width: 40,
        height: 5,
        backgroundColor: '#E2E8F0',
        borderRadius: 3,
        alignSelf: 'center',
        marginTop: 12,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingTop: 16,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    modalCatIconBg: {
        width: 44,
        height: 44,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1E293B',
    },
    modalSubtitle: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
        marginTop: 2,
    },
    modalCloseBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalLoadingContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    modalLoadingText: {
        marginTop: 16,
        fontSize: 14,
        color: '#64748B',
        fontWeight: '600',
    },
    modalEmptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    modalEmptyText: {
        fontSize: 14,
        color: '#64748B',
        fontWeight: '500',
    },
    modalTxCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#F8FAFC',
    },
    modalTxTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 4,
    },
    modalTxDate: {
        fontSize: 12,
        color: '#94A3B8',
        fontWeight: '500',
    },
    modalTxAmount: {
        fontSize: 15,
        fontWeight: '800',
    },
});

export default ChartsScreen;
