import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, Dimensions, RefreshControl, TouchableOpacity, Modal, Animated } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { G, Path, Circle, Text as SvgText, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import * as d3Shape from 'd3-shape';

const { width } = Dimensions.get('window');

const CHART_COLORS = [
    "#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#AA00FF", "#FF4444", "#7B1FA2", "#1976D2"
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ChartsScreen = ({ navigation }) => {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [pieData, setPieData] = useState([]);
    const [lineData, setLineData] = useState(null);
    const [summaryData, setSummaryData] = useState(null);

    // Filter States
    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [showMonthPicker, setShowMonthPicker] = useState(false);

    const fetchData = useCallback(async () => {
        if (!user) return;
        try {
            setLoading(true);
            const userId = String(user);

            const [catRes, dailyRes, summaryRes] = await Promise.all([
                api.get(`/api/transactions/category_distribution/${userId}`, {
                    params: { month: selectedMonth, year: selectedYear }
                }),
                api.get(`/api/transactions/analytics/daily-spending/${userId}`, {
                    params: { month: selectedMonth, year: selectedYear }
                }),
                api.get(`/api/transactions/monthly_summary/${userId}`, {
                    params: { month: selectedMonth, year: selectedYear }
                })
            ]);

            // Format Summary Data for Bar Chart
            if (summaryRes.data.success && summaryRes.data.data) {
                setSummaryData(summaryRes.data.data);
            } else {
                setSummaryData(null);
            }

            // Format Pie Chart Data
            if (catRes.data.success && catRes.data.data) {
                const maxItems = 6;
                // Ensure we explicitly filter out 'Income' or any positive cashflow type before mapping
                const expensesOnly = catRes.data.data.filter(c => c.category.toLowerCase() !== 'income');

                let mappedPie = expensesOnly.slice(0, maxItems).map((c, index) => ({
                    name: c.category,
                    value: Math.abs(c.totalAmount),
                    color: CHART_COLORS[index % CHART_COLORS.length]
                }));
                // Only show positive expenses
                setPieData(mappedPie.filter(p => p.value > 0));
            }

            // Format Line Chart Data for Spending
            if (dailyRes.data.success && dailyRes.data.data) {
                const dailyData = dailyRes.data.data;
                // Only take every few days to avoid crowding the X-axis
                const labels = [];
                const dataPoints = [];
                dailyData.forEach((d, i) => {
                    if (i % Math.ceil(dailyData.length / 6) === 0 || i === dailyData.length - 1) {
                        labels.push(String(d.day));
                    } else {
                        labels.push('');
                    }
                    dataPoints.push(d.amount);
                });

                if (dataPoints.length > 0) {
                    setLineData({
                        labels,
                        datasets: [{ data: dataPoints }]
                    });
                } else {
                    setLineData(null);
                }
            }
        } catch (error) {
            console.error('[Charts Error]:', error);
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
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading Analytics...</Text>
            </SafeAreaView>
        );
    }

    // --- Premium Donut Chart Logic ---
    const pieSize = width * 0.55;
    const pieRadius = pieSize / 2;
    const innerRadius = pieRadius - 30; // Creates Donut hole

    const PremiumDonutChart = () => {
        if (!pieData || pieData.length === 0) return null;

        // Create arcs array, ensuring default values to prevent crashes
        const validPieData = pieData.map(d => ({ ...d, value: isNaN(d.value) ? 0 : d.value }));
        const arcs = d3Shape.pie().value((item) => item.value)(validPieData);
        const totalExpense = validPieData.reduce((acc, curr) => acc + curr.value, 0);

        return (
            <View style={styles.donutContainer}>
                <View style={styles.donutChartWrapper}>
                    <Svg width={pieSize} height={pieSize}>
                        <G x={pieRadius} y={pieRadius}>
                            {arcs.map((arc, index) => {
                                const arcGenerator = d3Shape.arc()
                                    .outerRadius(pieRadius)
                                    .innerRadius(innerRadius)
                                    .padAngle(0.04)
                                    .cornerRadius(5);

                                return (
                                    <Path
                                        key={index}
                                        d={arcGenerator(arc) || ''}
                                        fill={pieData[index]?.color || '#CCC'}
                                    />
                                );
                            })}
                            {/* Center Text */}
                            <SvgText
                                x="0"
                                y="-6"
                                textAnchor="middle"
                                fontSize="12"
                                fill={COLORS.textMuted}
                                fontWeight="500"
                            >
                                Total Expense
                            </SvgText>
                            <SvgText
                                x="0"
                                y="18"
                                textAnchor="middle"
                                fontSize="18"
                                fill={COLORS.text}
                                fontWeight="bold"
                            >
                                {`₹${totalExpense.toLocaleString()}`}
                            </SvgText>
                        </G>
                    </Svg>
                </View>

                {/* Custom Premium Legend below */}
                <View style={styles.customLegendContainer}>
                    {pieData.map((item, idx) => (
                        <View key={idx} style={styles.legendItem}>
                            <View style={[styles.legendColorBox, { backgroundColor: item.color }]} />
                            <View style={styles.legendTextWrapper}>
                                <Text style={styles.legendLabel} numberOfLines={1}>{item.name}</Text>
                                <Text style={styles.legendValue}>₹{item.value.toLocaleString()}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            </View>
        );
    };

    // --- Premium Bar Chart Logic (Income vs Expense) ---
    const PremiumBarChart = () => {
        if (!summaryData) return null;

        const income = summaryData.totalIncome || 0;
        const expense = Math.abs(summaryData.totalExpenses || 0); // Convert neg expenses to positive for scaling
        const maxVal = Math.max(income, expense, 1); // Avoid division by zero

        const chartWidth = width - SPACING.lg * 2 - 32;
        const chartHeight = 160;

        // Dynamic scaling
        const maxBarWidth = chartWidth * 0.65; // Leave room for labels
        const incomeWidth = Math.max((income / maxVal) * maxBarWidth, 10);
        const expenseWidth = Math.max((expense / maxVal) * maxBarWidth, 10);

        const barHeight = 24;
        const barRadius = 12; // Fully rounded

        // Vertical positioning
        const incomeY = 40;
        const expenseY = 100;

        return (
            <View style={{ width: chartWidth, height: chartHeight, alignSelf: 'center', marginTop: 10 }}>
                <Svg width={chartWidth} height={chartHeight}>
                    <Defs>
                        {/* Income Premium Gradient (Emerald) */}
                        <LinearGradient id="gradIncome" x1="0%" y1="0%" x2="100%" y2="0%">
                            <Stop offset="0%" stopColor="#2E7D32" />
                            <Stop offset="100%" stopColor="#4CAF50" />
                        </LinearGradient>

                        {/* Expense Premium Gradient (Ruby/Orange) */}
                        <LinearGradient id="gradExpense" x1="0%" y1="0%" x2="100%" y2="0%">
                            <Stop offset="0%" stopColor="#C62828" />
                            <Stop offset="100%" stopColor="#FF5252" />
                        </LinearGradient>
                    </Defs>

                    {/* --- INCOME SECTION --- */}
                    {/* Label/Icon */}
                    <SvgText x="0" y={incomeY - 12} fill={COLORS.text} fontSize="14" fontWeight="bold">
                        Income
                    </SvgText>
                    {/* The Bar Track (Background) */}
                    <Rect
                        x="0" y={incomeY}
                        width={maxBarWidth} height={barHeight}
                        rx={barRadius} ry={barRadius}
                        fill={COLORS.card}
                        stroke="rgba(0,0,0,0.05)" strokeWidth="1"
                    />
                    {/* The Active Filled Bar */}
                    <Rect
                        x="0" y={incomeY}
                        width={incomeWidth} height={barHeight}
                        rx={barRadius} ry={barRadius}
                        fill="url(#gradIncome)"
                    />
                    {/* Value Text */}
                    <SvgText
                        x={maxBarWidth + 12} y={incomeY + 16}
                        fill={COLORS.text} fontSize="14" fontWeight="bold"
                    >
                        ₹{income.toLocaleString()}
                    </SvgText>

                    {/* --- EXPENSE SECTION --- */}
                    {/* Label/Icon */}
                    <SvgText x="0" y={expenseY - 12} fill={COLORS.text} fontSize="14" fontWeight="bold">
                        Expense
                    </SvgText>
                    {/* The Bar Track (Background) */}
                    <Rect
                        x="0" y={expenseY}
                        width={maxBarWidth} height={barHeight}
                        rx={barRadius} ry={barRadius}
                        fill={COLORS.card}
                        stroke="rgba(0,0,0,0.05)" strokeWidth="1"
                    />
                    {/* The Active Filled Bar */}
                    <Rect
                        x="0" y={expenseY}
                        width={expenseWidth} height={barHeight}
                        rx={barRadius} ry={barRadius}
                        fill="url(#gradExpense)"
                    />
                    {/* Value Text */}
                    <SvgText
                        x={maxBarWidth + 12} y={expenseY + 16}
                        fill={COLORS.text} fontSize="14" fontWeight="bold"
                    >
                        ₹{expense.toLocaleString()}
                    </SvgText>
                </Svg>
            </View>
        );
    };

    // --- Premium Area Chart Logic ---
    const PremiumAreaChart = () => {
        if (!lineData || !lineData.datasets || !lineData.datasets[0].data || lineData.datasets[0].data.length === 0) return null;

        const dataPoints = lineData.datasets[0].data;
        const labels = lineData.labels;

        const chartWidth = width - SPACING.lg * 2 - 32;
        const chartHeight = 200;
        const padding = { top: 20, bottom: 30, left: 45, right: 15 };

        const innerWidth = chartWidth - padding.left - padding.right;
        const innerHeight = chartHeight - padding.top - padding.bottom;

        const maxY = Math.max(...dataPoints, 100); // Ensure at least some height
        const minY = 0;

        // Scale functions
        const scaleX = (index) => padding.left + (index / Math.max(1, dataPoints.length - 1)) * innerWidth;
        const scaleY = (value) => padding.top + innerHeight - ((value - minY) / (maxY - minY)) * innerHeight;

        // Generate area (smooth curve)
        const areaGenerator = d3Shape.area()
            .x((d, i) => scaleX(i))
            .y0(scaleY(0))
            .y1(d => scaleY(d))
            .curve(d3Shape.curveMonotoneX);

        const lineGenerator = d3Shape.line()
            .x((d, i) => scaleX(i))
            .y(d => scaleY(d))
            .curve(d3Shape.curveMonotoneX);

        const areaPath = areaGenerator(dataPoints);
        const linePath = lineGenerator(dataPoints);

        // Number formatter for Y axis (Show K for thousands)
        const formatY = (val) => {
            if (val >= 1000) return `₹${(val / 1000).toFixed(1)}k`;
            return `₹${Math.round(val)}`;
        };

        return (
            <View style={{ width: chartWidth, height: chartHeight, alignSelf: 'center', marginTop: 10 }}>
                <Svg width={chartWidth} height={chartHeight}>
                    <Defs>
                        <LinearGradient id="gradientArea" x1="0%" y1="0%" x2="0%" y2="100%">
                            <Stop offset="0%" stopColor="#D4AF37" stopOpacity="0.4" />
                            <Stop offset="100%" stopColor="#D4AF37" stopOpacity="0.01" />
                        </LinearGradient>
                        <LinearGradient id="gradientLine" x1="0%" y1="0%" x2="100%" y2="0%">
                            <Stop offset="0%" stopColor="#D4AF37" />
                            <Stop offset="50%" stopColor="#FFDF73" />
                            <Stop offset="100%" stopColor="#D4AF37" />
                        </LinearGradient>
                    </Defs>

                    {/* Y-Axis Grid Lines & Labels */}
                    {[0, 0.5, 1].map((tick, i) => {
                        const yPos = scaleY(maxY * tick);
                        return (
                            <G key={`y-${i}`}>
                                <Path
                                    d={`M${padding.left},${yPos} L${chartWidth - padding.right},${yPos}`}
                                    stroke="rgba(0,0,0,0.05)"
                                    strokeWidth="1"
                                    strokeDasharray="4,4"
                                />
                                <SvgText
                                    x={padding.left - 8}
                                    y={yPos + 4}
                                    fill={COLORS.textMuted}
                                    fontSize="11"
                                    fontWeight="600"
                                    textAnchor="end"
                                >
                                    {formatY(maxY * tick)}
                                </SvgText>
                            </G>
                        );
                    })}

                    {/* X-Axis Labels */}
                    {labels.map((label, i) => {
                        if (!label || label === '') return null;
                        return (
                            <SvgText
                                key={`x-${i}`}
                                x={scaleX(i)}
                                y={chartHeight - 5}
                                fill={COLORS.textMuted}
                                fontSize="11"
                                fontWeight="600"
                                textAnchor="middle"
                            >
                                {label}
                            </SvgText>
                        );
                    })}

                    {/* The Filled Area */}
                    <Path d={areaPath} fill="url(#gradientArea)" />

                    {/* The Stroke Line */}
                    <Path d={linePath} fill="none" stroke="url(#gradientLine)" strokeWidth="3" />

                    {/* Data Points Highlights (Max & Current) */}
                    {dataPoints.map((val, i) => {
                        // Highlight max value and the final data point
                        if (val === maxY || i === dataPoints.length - 1) {
                            return (
                                <Circle
                                    key={`dot-${i}`}
                                    cx={scaleX(i)}
                                    cy={scaleY(val)}
                                    r="4"
                                    fill={COLORS.card}
                                    stroke="#D4AF37"
                                    strokeWidth="2.5"
                                />
                            );
                        }
                        return null;
                    })}
                </Svg>
            </View>
        );
    };

    // --- Premium Insights Footer Logic ---
    const PremiumFooter = () => {
        if (!summaryData) return null;

        const income = summaryData.totalIncome || 0;
        const expense = Math.abs(summaryData.totalExpenses || 0);
        const difference = income - expense;

        let iconName = "track-changes";
        let iconColor = "#D4AF37"; // Gold default
        let title = "Monthly Insight";
        let message = "Keep tracking your spending to stay on top of your financial goals.";

        if (income > 0 && difference > 0) {
            iconName = "check-circle";
            iconColor = "#4CAF50";
            title = "Great Job!";
            message = `You've saved ₹${difference.toLocaleString()} so far this month. Keep up the good work!`;
        } else if (expense > income && income > 0) {
            iconName = "warning";
            iconColor = "#F44336";
            title = "Watch your Spending";
            message = `You've spent ₹${Math.abs(difference).toLocaleString()} more than your recorded income.`;
        } else if (income === 0 && expense > 0) {
            iconName = "info";
            iconColor = COLORS.primary;
            title = "Tracking Expenses";
            message = `You've logged ₹${expense.toLocaleString()} in expenses. Don't forget to log your income!`;
        }

        return (
            <View style={styles.footerContainer}>
                <View style={[styles.footerIconWrapper, { backgroundColor: `${iconColor}20` }]}>
                    <MaterialIcons name={iconName} size={28} color={iconColor} />
                </View>
                <View style={styles.footerTextWrapper}>
                    <Text style={styles.footerTitle}>{title}</Text>
                    <Text style={styles.footerMessage}>{message}</Text>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Month Picker Modal */}
            <Modal
                visible={showMonthPicker}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setShowMonthPicker(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select Month</Text>
                            <TouchableOpacity onPress={() => setShowMonthPicker(false)}>
                                <MaterialIcons name="close" size={24} color={COLORS.text} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.yearSelector}>
                            <TouchableOpacity onPress={() => setSelectedYear(prev => prev - 1)}>
                                <MaterialIcons name="chevron-left" size={28} color={COLORS.primary} />
                            </TouchableOpacity>
                            <Text style={styles.yearText}>{selectedYear}</Text>
                            <TouchableOpacity onPress={() => setSelectedYear(prev => prev + 1)}>
                                <MaterialIcons name="chevron-right" size={28} color={COLORS.primary} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.monthGrid}>
                            {MONTHS.map((monthStr, index) => {
                                const monthNum = index + 1;
                                const isSelected = monthNum === selectedMonth;
                                return (
                                    <TouchableOpacity
                                        key={monthStr}
                                        style={[styles.monthItem, isSelected && styles.monthItemSelected]}
                                        onPress={() => {
                                            setSelectedMonth(monthNum);
                                            setShowMonthPicker(false);
                                        }}
                                    >
                                        <Text style={[styles.monthItemText, isSelected && styles.monthItemTextSelected]}>
                                            {monthStr}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </View>
            </Modal>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            >
                {/* Premium Hero Section */}
                <View style={styles.heroSection}>
                    <View style={styles.proBadgeContainer}>
                        <MaterialIcons name="workspace-premium" size={14} color="#D4AF37" />
                        <Text style={styles.proBadgeText}>PRO</Text>
                    </View>
                    <View style={styles.heroIconWrapper}>
                        <MaterialIcons name="insert-chart-outlined" size={40} color="#D4AF37" />
                    </View>
                    <Text style={styles.heroTitle}>Analytics Center</Text>

                    {/* Date Filter Button */}
                    <TouchableOpacity
                        style={styles.dateFilterBtn}
                        onPress={() => setShowMonthPicker(true)}
                    >
                        <Text style={styles.dateFilterText}>
                            {MONTHS[selectedMonth - 1]} {selectedYear}
                        </Text>
                        <MaterialIcons name="arrow-drop-down" size={20} color="white" />
                    </TouchableOpacity>
                </View>

                {/* Main Content */}
                <View style={styles.listContainer}>

                    {/* Income vs Expense (Bar Chart) */}
                    <Text style={styles.sectionTitle}>Cash Flow Overview</Text>
                    <View style={styles.chartCard}>
                        {summaryData ? (
                            <PremiumBarChart />
                        ) : (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No summary data available.</Text>
                            </View>
                        )}
                    </View>

                    {/* Expense Categories (Pie Chart) */}
                    <Text style={styles.sectionTitle}>Expense Categories</Text>
                    <View style={styles.chartCard}>
                        {pieData.length > 0 ? (
                            <PremiumDonutChart />
                        ) : (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No category data available this month.</Text>
                            </View>
                        )}
                    </View>

                    {/* Daily Spending Trend (Area Chart) */}
                    <Text style={styles.sectionTitle}>Daily Spending Trend</Text>
                    <View style={styles.chartCard}>
                        {lineData ? (
                            <PremiumAreaChart />
                        ) : (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No spending data available this month.</Text>
                            </View>
                        )}
                    </View>

                    {/* Premium Insights Footer */}
                    <PremiumFooter />
                </View>

            </ScrollView>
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
    loadingText: {
        marginTop: SPACING.md,
        color: COLORS.primary,
        fontWeight: 'bold',
        letterSpacing: 1,
    },
    scrollContent: {
        paddingBottom: SPACING.xxl * 2,
    },
    // Hero Styles
    heroSection: {
        alignItems: 'center',
        paddingVertical: SPACING.xxl,
        backgroundColor: '#1A362B', // Premium dark green
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        elevation: 15,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 15 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        marginBottom: SPACING.xl,
        position: 'relative',
    },
    proBadgeContainer: {
        position: 'absolute',
        top: SPACING.xl,
        right: SPACING.lg,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 175, 55, 0.15)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    proBadgeText: {
        color: '#D4AF37',
        fontSize: 10,
        fontWeight: '900',
        marginLeft: 4,
        letterSpacing: 1,
    },
    heroIconWrapper: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(212, 175, 55, 0.15)', // Gold tint
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.lg,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    heroTitle: {
        fontSize: 26,
        fontWeight: '800',
        color: 'white',
        letterSpacing: 0.5,
    },
    dateFilterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        marginTop: SPACING.md,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    dateFilterText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 14,
        marginRight: 4,
    },
    // List Styles
    listContainer: {
        paddingHorizontal: SPACING.lg,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: SPACING.md,
        marginTop: SPACING.md,
        marginLeft: SPACING.xs,
    },
    chartCard: {
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: 16,
        marginBottom: SPACING.lg,
        elevation: 8,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden'
    },
    emptyContainer: {
        padding: SPACING.xl,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyText: {
        color: COLORS.textMuted,
        fontStyle: 'italic',
        fontSize: 14,
    },
    // Donut Styles
    donutContainer: {
        width: '100%',
        alignItems: 'center',
    },
    donutChartWrapper: {
        marginTop: SPACING.md,
        marginBottom: SPACING.lg,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 4,
    },
    customLegendContainer: {
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        paddingHorizontal: SPACING.sm,
        marginTop: SPACING.sm,
    },
    legendItem: {
        width: '48%', // Allow 2 items per row
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: SPACING.md,
        backgroundColor: 'rgba(0,0,0,0.02)',
        padding: 8,
        borderRadius: 8,
    },
    legendColorBox: {
        width: 14,
        height: 14,
        borderRadius: 4,
        marginRight: 10,
    },
    legendTextWrapper: {
        flex: 1,
    },
    legendLabel: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    legendValue: {
        fontSize: 14,
        color: COLORS.text,
        fontWeight: 'bold',
        marginTop: 2,
    },
    // Bar Chart Styles
    barChartContainer: {
        width: '100%',
        paddingVertical: SPACING.sm,
    },
    barRow: {
        flexDirection: 'column',
    },
    barLabelWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    barLabel: {
        fontSize: 14,
        color: COLORS.text,
        fontWeight: 'bold',
        marginLeft: 4,
    },
    barTrack: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
    },
    barFill: {
        height: 18,
        borderRadius: 9,
    },
    barValueText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.text,
        marginLeft: 12,
    },
    barDivider: {
        height: 1,
        backgroundColor: 'rgba(0,0,0,0.05)',
        width: '100%',
        marginVertical: SPACING.md,
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: SPACING.lg,
        width: '85%',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    yearSelector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        marginBottom: SPACING.md,
    },
    yearText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    monthGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    monthItem: {
        width: '30%',
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 10,
        marginBottom: SPACING.md,
        backgroundColor: 'rgba(0,0,0,0.03)',
    },
    monthItemSelected: {
        backgroundColor: COLORS.primary,
    },
    monthItemText: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    monthItemTextSelected: {
        color: 'white',
        fontWeight: 'bold',
    },
    // Footer Styles
    footerContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        marginVertical: SPACING.xl,
        padding: SPACING.lg,
        borderRadius: BORDER_RADIUS.lg,
        elevation: 10,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.1,
        shadowRadius: 15,
        borderLeftWidth: 4,
        borderLeftColor: '#D4AF37', // Gold highlight
    },
    footerIconWrapper: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.md,
    },
    footerTextWrapper: {
        flex: 1,
    },
    footerTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 4,
    },
    footerMessage: {
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 18,
    }
});

export default ChartsScreen;
