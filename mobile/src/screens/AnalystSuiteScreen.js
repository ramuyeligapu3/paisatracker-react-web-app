import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    Dimensions,
    RefreshControl,
    TouchableOpacity,
    Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { SPACING } from '../theme/theme';
import { Feather, MaterialCommunityIcons, FontAwesome5, Ionicons } from '@expo/vector-icons';
import Svg, { G, Path, Circle, Text as SvgText, Defs, LinearGradient, Stop, Rect, Line } from 'react-native-svg';
import Skeleton from '../components/Skeleton';

const { width } = Dimensions.get('window');

const AnalystSuiteSkeleton = () => {
    const s = useMemo(() => getStyles(), [global.isDarkMode]);
    return (
        <ScrollView style={{ flex: 1, padding: SPACING.md }} showsVerticalScrollIndicator={false}>
            {/* Bento Grid Skeleton */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 12 }}>
                {[1, 2, 3, 4, 5, 6].map(i => (
                    <View key={i} style={[s.bentoCard, { flexDirection: 'row', alignItems: 'center' }]}>
                        <Skeleton width={36} height={36} borderRadius={18} style={{ marginRight: 10 }} />
                        <View style={{ flex: 1 }}>
                            <Skeleton width="50%" height={12} style={{ marginBottom: 6 }} />
                            <Skeleton width="80%" height={16} />
                        </View>
                    </View>
                ))}
            </View>

            {/* Line Chart Panel Skeleton */}
            <View style={s.panelCard}>
                <Skeleton width="60%" height={18} style={{ marginBottom: 6 }} />
                <Skeleton width="90%" height={12} style={{ marginBottom: 20 }} />
                <Skeleton width="100%" height={140} borderRadius={12} />
            </View>

            {/* List Outflows Panel Skeleton */}
            <View style={[s.panelCard, { marginBottom: 16 }]}>
                <Skeleton width="50%" height={18} style={{ marginBottom: 6 }} />
                <Skeleton width="85%" height={12} style={{ marginBottom: 16 }} />
                {[1, 2, 3].map(i => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: i < 3 ? 1 : 0, borderBottomColor: COLORS.border }}>
                        <Skeleton width={32} height={32} borderRadius={16} style={{ marginRight: 12 }} />
                        <View style={{ flex: 1 }}>
                            <Skeleton width="50%" height={14} style={{ marginBottom: 6 }} />
                            <Skeleton width="70%" height={10} />
                        </View>
                        <Skeleton width={60} height={16} />
                    </View>
                ))}
            </View>
        </ScrollView>
    );
};

// Light Theme Design Tokens matching src/theme/theme.js
const COLORS = {
    primary: '#2ABB8C', // Brand Teal
    primaryDark: '#11221B', // Dark Green
    get primaryLight() { return global.isDarkMode ? 'rgba(42, 187, 140, 0.12)' : '#E6F8F0'; },
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
    success: '#83B692',
    danger: '#E27D60',
    warning: '#F3C969',
    accent: '#E88D67',
};

const CATEGORY_ICONS = {
    'food & dining': { icon: 'fast-food', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.1)' },
    'groceries': { icon: 'basket', color: '#10B981', bg: 'rgba(16, 185, 129, 0.1)' },
    'housing/rent': { icon: 'home', color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.1)' },
    'transportation': { icon: 'car', color: '#8B5CF6', bg: 'rgba(139, 92, 246, 0.1)' },
    'fuel': { icon: 'water', color: '#EC4899', bg: 'rgba(236, 72, 153, 0.1)' },
    'bills & utilities': { icon: 'receipt', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.1)' },
    'shopping': { icon: 'bag', color: '#06B6D4', bg: 'rgba(6, 182, 212, 0.1)' },
    'entertainment': { icon: 'film', color: '#D946EF', bg: 'rgba(217, 70, 239, 0.1)' },
    'healthcare': { icon: 'medical', color: '#14B8A6', bg: 'rgba(20, 184, 166, 0.1)' },
    'education': { icon: 'book', color: '#6366F1', bg: 'rgba(99, 102, 241, 0.1)' },
    'income': { icon: 'cash', color: '#22C55E', bg: 'rgba(34, 197, 94, 0.1)' },
    'other': { icon: 'ellipsis-horizontal', color: '#9CA3AF', bg: 'rgba(156, 163, 175, 0.1)' },
};

const getCategoryIcon = (catName) => {
    const key = (catName || '').toLowerCase();
    for (const [k, v] of Object.entries(CATEGORY_ICONS)) {
        if (key.includes(k) || k.includes(key)) return v;
    }
    return CATEGORY_ICONS.other;
};

const AnalystSuiteScreen = ({ navigation }) => {
    const { user } = useAuth();
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);
    
    // UI Navigation Tab
    const [activeTab, setActiveTab] = useState('Overview'); // 'Overview', 'Trends', 'Behavioral'

    // Data Loading states
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Full Analysis Data State
    const [analysisData, setAnalysisData] = useState({
        summary: { totalIncome: 0, totalExpenses: 0, netBalance: 0, savingsRate: 0, healthScore: 0, runway: 0, savingsVelocity: 0 },
        wealthTrajectory: [],
        forecast: [],
        topExpenses: [],
        momentumAlerts: [],
        categoryDistribution: [],
        categoryTrends: { months: [], categories: [], trends: {} },
        behavior: [],
        monthlyPerformance: []
    });

    const fetchAnalysisData = useCallback(async () => {
        try {
            const res = await api.get('/api/transactions/full-analysis');
            const data = res.data.data || res.data;
            if (data) {
                setAnalysisData(data);
            }
        } catch (error) {
            console.error('[Analyst Suite Error]:', error?.response?.data || error.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        setLoading(true);
        fetchAnalysisData();
    }, [fetchAnalysisData]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchAnalysisData();
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
                {/* Analyst Suite Header Banner */}
                <View style={styles.header}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 12 }}>
                            <Feather name="arrow-left" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                        <View>
                            <Text style={styles.headerTitle}>Financial Analyst Suite</Text>
                            <Text style={styles.headerSubtitle}>Running AI Financial Audit...</Text>
                        </View>
                    </View>
                </View>
                <AnalystSuiteSkeleton />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            {/* Analyst Suite Header Banner */}
            <View style={styles.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 12 }}>
                        <Feather name="arrow-left" size={24} color={COLORS.text} />
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Financial Analyst Suite</Text>
                        <Text style={styles.headerSubtitle}>Predictive modeling & multi-dimensional intelligence.</Text>
                    </View>
                </View>
                <TouchableOpacity style={styles.auditIcon} onPress={onRefresh}>
                    <Ionicons name="sparkles" size={20} color={COLORS.primary} />
                </TouchableOpacity>
            </View>

            {/* Segmented Top Tabs */}
            <View style={styles.tabsContainer}>
                {['Overview', 'Category Trends', 'Behavioral'].map(tab => (
                    <TouchableOpacity
                        key={tab}
                        style={[styles.tabButton, activeTab === tab && styles.activeTabButton]}
                        onPress={() => setActiveTab(tab)}
                    >
                        <Text style={[styles.tabButtonText, activeTab === tab && styles.activeTabButtonText]}>
                            {tab === 'Category Trends' ? 'MoM Trends' : tab}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Main scroll content */}
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
                showsVerticalScrollIndicator={false}
            >
                {activeTab === 'Overview' && <OverviewTab data={analysisData} />}
                {activeTab === 'Category Trends' && <TrendsTab data={analysisData} />}
                {activeTab === 'Behavioral' && <BehavioralTab data={analysisData} />}
            </ScrollView>
        </SafeAreaView>
    );
};

// ==========================================
// TAB 1: OVERVIEW COMPONENT (LIGHT THEME)
// ==========================================
const OverviewTab = ({ data }) => {
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);
    const { summary, wealthTrajectory, forecast, topExpenses, momentumAlerts, categoryDistribution, monthlyPerformance } = data;

    // SVG parameters for wealth trajectory line chart
    const fullTrajectory = [...(wealthTrajectory || []), ...(forecast || [])];
    const pointsCount = fullTrajectory.length;

    // Draw SVG Line Chart
    let lineChartPath = '';
    let areaPath = '';
    let forecastPath = '';
    let points = [];
    const chartWidth = width - 48;
    const chartHeight = 140;

    if (pointsCount > 1) {
        const maxVal = Math.max(...fullTrajectory.map(p => p.value), 1000);
        const minVal = Math.min(...fullTrajectory.map(p => p.value), 0);
        const range = maxVal - minVal || 1;

        const getX = (i) => (i / (pointsCount - 1)) * chartWidth;
        const getY = (val) => chartHeight - ((val - minVal) / range) * (chartHeight - 20) - 10;

        points = fullTrajectory.map((p, i) => ({ x: getX(i), y: getY(p.value), isForecast: p.isForecast }));

        const historicalPoints = points.filter(p => !p.isForecast);
        const forecastPoints = points.filter(p => p.isForecast || p === points[historicalPoints.length - 1]);

        if (historicalPoints.length > 0) {
            lineChartPath = `M ${historicalPoints[0].x} ${historicalPoints[0].y} ` +
                historicalPoints.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
            
            areaPath = `${lineChartPath} L ${historicalPoints[historicalPoints.length - 1].x} ${chartHeight} L ${historicalPoints[0].x} ${chartHeight} Z`;
        }

        if (forecastPoints.length > 0) {
            forecastPath = `M ${forecastPoints[0].x} ${forecastPoints[0].y} ` +
                forecastPoints.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
        }
    }

    // Health score circular ring (Bento compact size)
    const radiusSmall = 14;
    const strokeWidthSmall = 3;
    const circSmall = 2 * Math.PI * radiusSmall;
    const scoreVal = summary.healthScore || 0;
    const strokeDashoffsetSmall = circSmall - (Math.min(100, Math.max(0, scoreVal)) / 100) * circSmall;

    return (
        <View>
            {/* Bento KPI Grid */}
            <View style={styles.bentoGrid}>
                {/* 1. Capital Inflow */}
                <View style={styles.bentoCard}>
                    <View style={[styles.bentoIconContainer, { backgroundColor: 'rgba(42, 187, 140, 0.08)' }]}>
                        <Feather name="arrow-down-left" size={18} color={COLORS.primary} />
                    </View>
                    <View style={styles.bentoInfo}>
                        <Text style={styles.bentoLabel}>Capital Inflow</Text>
                        <Text style={styles.bentoValue} numberOfLines={1}>
                            ₹{summary.totalIncome.toLocaleString('en-IN')}
                        </Text>
                    </View>
                </View>

                {/* 2. Total Outflow */}
                <View style={styles.bentoCard}>
                    <View style={[styles.bentoIconContainer, { backgroundColor: 'rgba(226, 125, 96, 0.08)' }]}>
                        <Feather name="arrow-up-right" size={18} color={COLORS.danger} />
                    </View>
                    <View style={styles.bentoInfo}>
                        <Text style={styles.bentoLabel}>Total Outflow</Text>
                        <Text style={[styles.bentoValue, { color: COLORS.danger }]} numberOfLines={1}>
                            ₹{summary.totalExpenses.toLocaleString('en-IN')}
                        </Text>
                    </View>
                </View>

                {/* 3. Net Surplus */}
                <View style={styles.bentoCard}>
                    <View style={[styles.bentoIconContainer, { backgroundColor: 'rgba(99, 102, 241, 0.08)' }]}>
                        <Feather name="activity" size={18} color="#6366F1" />
                    </View>
                    <View style={styles.bentoInfo}>
                        <Text style={styles.bentoLabel}>Net Surplus</Text>
                        <Text style={styles.bentoValue} numberOfLines={1}>
                            ₹{summary.netBalance.toLocaleString('en-IN')}
                        </Text>
                    </View>
                </View>

                {/* 4. Vitality Score */}
                <View style={styles.bentoCard}>
                    <View style={styles.bentoRingWrapper}>
                        <Svg width={38} height={38} viewBox="0 0 38 38">
                            <Circle cx="19" cy="19" r={radiusSmall} fill="transparent" stroke="#E8ECF4" strokeWidth={strokeWidthSmall} />
                            <Circle
                                cx="19"
                                cy="19"
                                r={radiusSmall}
                                fill="transparent"
                                stroke={COLORS.primary}
                                strokeWidth={strokeWidthSmall}
                                strokeDasharray={circSmall}
                                strokeDashoffset={strokeDashoffsetSmall}
                                strokeLinecap="round"
                                transform="rotate(-90 19 19)"
                            />
                            <SvgText x="19" y="22.5" textAnchor="middle" fontSize="9" fontWeight="bold" fill={COLORS.text}>
                                {scoreVal}
                            </SvgText>
                        </Svg>
                    </View>
                    <View style={styles.bentoInfo}>
                        <Text style={styles.bentoLabel}>Vitality Score</Text>
                        <Text style={styles.bentoValue}>
                            {scoreVal > 80 ? 'Excellent' : scoreVal > 60 ? 'Strong' : 'At Risk'}
                        </Text>
                    </View>
                </View>

                {/* 5. Emergency Runway */}
                <View style={styles.bentoCard}>
                    <View style={[styles.bentoIconContainer, { backgroundColor: 'rgba(243, 201, 105, 0.08)' }]}>
                        <Feather name="clock" size={18} color={COLORS.warning} />
                    </View>
                    <View style={styles.bentoInfo}>
                        <Text style={styles.bentoLabel}>Runway</Text>
                        <Text style={styles.bentoValue}>
                            {summary.runway === 99 ? '∞' : `${summary.runway} mo`}
                        </Text>
                    </View>
                </View>

                {/* 6. Savings Velocity */}
                <View style={styles.bentoCard}>
                    <View style={[styles.bentoIconContainer, { backgroundColor: summary.savingsVelocity >= 0 ? 'rgba(42, 187, 140, 0.08)' : 'rgba(226, 125, 96, 0.08)' }]}>
                        <Feather
                            name={summary.savingsVelocity >= 0 ? 'trending-up' : 'trending-down'}
                            size={18}
                            color={summary.savingsVelocity >= 0 ? COLORS.primary : COLORS.danger}
                        />
                    </View>
                    <View style={styles.bentoInfo}>
                        <Text style={styles.bentoLabel}>Velocity</Text>
                        <Text style={[styles.bentoValue, { color: summary.savingsVelocity >= 0 ? COLORS.primary : COLORS.danger }]}>
                            {summary.savingsVelocity > 0 ? '+' : ''}{summary.savingsVelocity}%
                        </Text>
                    </View>
                </View>
            </View>

            {/* Momentum Alert Banner (Category spending spikes) */}
            {momentumAlerts && momentumAlerts.length > 0 && (
                <View style={styles.alertBanner}>
                    <Ionicons name="warning" size={20} color={COLORS.danger} style={{ marginRight: 10 }} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.alertBannerTitle}>Spending Spikes Detected</Text>
                        {momentumAlerts.map((alert, idx) => (
                            <Text key={idx} style={styles.alertBannerText}>
                                • <Text style={{ fontWeight: 'bold' }}>{alert.category}</Text> spending spiked by <Text style={{ color: COLORS.danger, fontWeight: 'bold' }}>{alert.increase}%</Text> MoM (₹{Math.round(alert.current).toLocaleString('en-IN')})
                            </Text>
                        ))}
                    </View>
                </View>
            )}

            {/* Predictive Wealth Trajectory Line Chart */}
            <View style={styles.panelCard}>
                <Text style={styles.panelHeader}>Wealth Trajectory & AI Projection</Text>
                <Text style={styles.panelSubtitle}>Historical cumulative savings with a 3-month mathematical projection.</Text>

                {pointsCount > 1 ? (
                    <View style={{ marginTop: 15, alignItems: 'center' }}>
                        <Svg width={chartWidth} height={chartHeight}>
                            <Defs>
                                <LinearGradient id="trajGrad" x1="0" y1="0" x2="0" y2="1">
                                    <Stop offset="0%" stopColor={COLORS.primary} stopOpacity="0.18" />
                                    <Stop offset="100%" stopColor={COLORS.primary} stopOpacity="0.0" />
                                </LinearGradient>
                            </Defs>

                            {/* Area fill */}
                            {areaPath ? <Path d={areaPath} fill="url(#trajGrad)" /> : null}

                            {/* Solid historical line */}
                            {lineChartPath ? <Path d={lineChartPath} fill="none" stroke={COLORS.primary} strokeWidth="3" strokeLinecap="round" /> : null}

                            {/* Dashed forecast line */}
                            {forecastPath ? <Path d={forecastPath} fill="none" stroke={COLORS.danger} strokeWidth="2.5" strokeDasharray="5,5" strokeLinecap="round" /> : null}

                            {/* Nodes */}
                            {points.map((p, i) => (
                                <Circle
                                    key={i}
                                    cx={p.x}
                                    cy={p.y}
                                    r={p.isForecast ? 3.5 : 4.5}
                                    fill={p.isForecast ? COLORS.danger : COLORS.primary}
                                    stroke="#FFFFFF"
                                    strokeWidth="1.5"
                                />
                            ))}
                        </Svg>

                        {/* Month labels under line chart */}
                        <View style={[styles.chartLabelsRow, { width: chartWidth }]}>
                            {fullTrajectory.map((p, idx) => {
                                if (pointsCount > 7 && idx % 2 !== 0 && idx !== pointsCount - 1) return null;
                                return (
                                    <Text key={idx} style={styles.chartLabelText}>
                                        {p.name || p.month}
                                    </Text>
                                );
                            })}
                        </View>
                    </View>
                ) : (
                    <View style={styles.emptyChartWrap}>
                        <Text style={styles.emptyChartText}>Logging transactions will activate predictive trajectory modeling.</Text>
                    </View>
                )}
            </View>

            {/* Outflow Drivers */}
            <View style={styles.panelCard}>
                <Text style={styles.panelHeader}>Primary Outflow Drivers</Text>
                <Text style={styles.panelSubtitle}>Your single largest individual expense transactions this period.</Text>
                <View style={{ marginTop: 12 }}>
                    {topExpenses && topExpenses.length > 0 ? (
                        topExpenses.map((expense, idx) => {
                            const config = getCategoryIcon(expense.category);
                            return (
                                <View key={idx} style={styles.expenseRow}>
                                    <View style={[styles.iconCircle, { backgroundColor: config.bg }]}>
                                        <Ionicons name={config.icon} size={16} color={config.color} />
                                    </View>
                                    <View style={{ flex: 1, marginLeft: 12 }}>
                                        <Text style={styles.expenseTitle} numberOfLines={1}>{expense.description}</Text>
                                        <Text style={styles.expenseSubText}>{expense.date} • {expense.category}</Text>
                                    </View>
                                    <Text style={styles.expenseAmount}>
                                        -₹{Math.round(expense.amount).toLocaleString('en-IN')}
                                    </Text>
                                </View>
                            );
                        })
                    ) : (
                        <Text style={styles.emptyText}>No outflows logged yet.</Text>
                    )}
                </View>
            </View>

            {/* Allocation Distribution */}
            <View style={styles.panelCard}>
                <Text style={styles.panelHeader}>Allocation Breakdown</Text>
                <Text style={styles.panelSubtitle}>Relative distribution of budget capital across expense categories.</Text>

                {categoryDistribution && categoryDistribution.length > 0 ? (
                    <View style={styles.donutContainer}>
                        <View style={{ width: '100%' }}>
                            {categoryDistribution.slice(0, 5).map((item, idx) => {
                                const totalExp = summary.totalExpenses || 1;
                                const percent = Math.min(100, Math.round((item.value / totalExp) * 100));
                                const config = getCategoryIcon(item.name);
                                return (
                                    <View key={idx} style={styles.allocationRow}>
                                        <View style={styles.allocHeader}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <Ionicons name={config.icon} size={14} color={config.color} style={{ marginRight: 6 }} />
                                                <Text style={styles.allocName}>{item.name}</Text>
                                            </View>
                                            <Text style={styles.allocValue}>
                                                ₹{Math.round(item.value).toLocaleString('en-IN')} ({percent}%)
                                            </Text>
                                        </View>
                                        <View style={styles.allocProgressBg}>
                                            <View style={[styles.allocProgressFill, { width: `${percent}%`, backgroundColor: config.color }]} />
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    </View>
                ) : (
                    <View style={styles.emptyChartWrap}>
                        <Text style={styles.emptyChartText}>No category distribution records.</Text>
                    </View>
                )}
            </View>

            {/* Monthly Performance */}
            <View style={styles.panelCard}>
                <Text style={styles.panelHeader}>Monthly Capital Flow Comparison</Text>
                <Text style={styles.panelSubtitle}>Inflow vs Outflow analysis for the last 6 months.</Text>

                {monthlyPerformance && monthlyPerformance.length > 0 ? (
                    <View style={{ marginTop: 20 }}>
                        <View style={styles.sideBySideChartRow}>
                            {monthlyPerformance.map((item, idx) => {
                                const maxVal = Math.max(...monthlyPerformance.flatMap(m => [m.income, m.expense]), 1000);
                                const incHeight = Math.max(8, (item.income / maxVal) * 80);
                                const expHeight = Math.max(8, (item.expense / maxVal) * 80);
                                return (
                                    <View key={idx} style={styles.sideBySideCol}>
                                        <View style={styles.barsContainerWrap}>
                                            <View style={[styles.sbsBar, { height: incHeight, backgroundColor: COLORS.primary }]} />
                                            <View style={[styles.sbsBar, { height: expHeight, backgroundColor: COLORS.danger }]} />
                                        </View>
                                        <Text style={styles.sbsLabelText}>{item.month}</Text>
                                    </View>
                                );
                            })}
                        </View>
                        {/* Legend */}
                        <View style={styles.legendRow}>
                            <View style={styles.legendItem}>
                                <View style={[styles.legendIndicator, { backgroundColor: COLORS.primary }]} />
                                <Text style={styles.legendText}>Inflow</Text>
                            </View>
                            <View style={styles.legendItem}>
                                <View style={[styles.legendIndicator, { backgroundColor: COLORS.danger }]} />
                                <Text style={styles.legendText}>Outflow</Text>
                            </View>
                        </View>
                    </View>
                ) : (
                    <View style={styles.emptyChartWrap}>
                        <Text style={styles.emptyChartText}>Historical data will populate this chart.</Text>
                    </View>
                )}
            </View>
        </View>
    );
};

// ==========================================
// TAB 2: CATEGORY TRENDS COMPONENT (HEATMAP)
// ==========================================
const TrendsTab = ({ data }) => {
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);
    const { categoryTrends } = data;

    if (!categoryTrends || !categoryTrends.months || categoryTrends.months.length === 0) {
        return (
            <View style={styles.emptyChartWrap}>
                <Text style={styles.emptyChartText}>Insufficient history to map category trends. Keep logging transactions.</Text>
            </View>
        );
    }

    const { months, categories, trends } = categoryTrends;

    return (
        <View style={styles.panelCard}>
            <Text style={styles.panelHeader}>MoM Category Trends Matrix</Text>
            <Text style={styles.panelSubtitle}>Month-over-Month expenditure heatmap detailing outflows in each sector.</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={true} style={{ marginTop: 15 }}>
                <View style={styles.heatmapTable}>
                    {/* Header Columns */}
                    <View style={styles.heatmapRow}>
                        <View style={[styles.heatmapTh, styles.heatmapThCategory]}>
                            <Text style={styles.heatmapThText}>Category</Text>
                        </View>
                        {months.map(m => (
                            <View key={m} style={styles.heatmapTh}>
                                <Text style={styles.heatmapThText}>{m.split(' ')[0]}</Text>
                            </View>
                        ))}
                        <View style={[styles.heatmapTh, { width: 75 }]}>
                            <Text style={styles.heatmapThText}>Avg/Mo</Text>
                        </View>
                        <View style={[styles.heatmapTh, { width: 55 }]}>
                            <Text style={styles.heatmapThText}>Trend</Text>
                        </View>
                    </View>

                    {/* Heatmap Rows */}
                    {categories.map(cat => {
                        const values = months.map(m => trends[m]?.[cat] || 0);
                        const validValues = values.filter(v => v > 0);
                        const avg = validValues.length > 0 ? validValues.reduce((a, b) => a + b, 0) / validValues.length : 0;

                        // Trend determination (last vs second last)
                        const lastVal = values[values.length - 1] || 0;
                        const prevVal = values[values.length - 2] || 0;
                        const trend = lastVal > prevVal * 1.1 ? 'rising' : lastVal < prevVal * 0.9 ? 'falling' : 'stable';

                        const maxVal = Math.max(...values, 1);

                        return (
                            <View key={cat} style={styles.heatmapRow}>
                                <View style={[styles.heatmapTd, styles.heatmapThCategory]}>
                                    <Text style={styles.heatmapTdCategoryText} numberOfLines={1}>{cat}</Text>
                                </View>

                                {months.map(m => {
                                    const val = trends[m]?.[cat] || 0;
                                    const intensity = val / maxVal;

                                    const bgColor = val > 0
                                        ? `rgba(225, 29, 72, ${0.1 + intensity * 0.7})`
                                        : global.isDarkMode ? 'rgba(50, 62, 55, 0.5)' : 'rgba(248, 250, 252, 0.5)';

                                    const textColor = val > 0
                                        ? (intensity > 0.5 ? '#FFFFFF' : (global.isDarkMode ? '#E1E8E4' : '#1E232C'))
                                        : COLORS.textMuted;

                                    return (
                                        <View key={m} style={[styles.heatmapTd, { backgroundColor: bgColor }]}>
                                            <Text style={[styles.heatmapValText, { color: textColor }]}>
                                                {val > 0 ? `₹${Math.round(val)}` : '—'}
                                            </Text>
                                        </View>
                                    );
                                })}

                                <View style={[styles.heatmapTd, { width: 75, backgroundColor: global.isDarkMode ? 'rgba(50,62,55,0.6)' : '#F9F8F6' }]}>
                                    <Text style={[styles.heatmapValText, { fontWeight: '700', color: COLORS.text }]}>
                                        ₹{Math.round(avg)}
                                    </Text>
                                </View>

                                <View style={[styles.heatmapTd, { width: 55, justifyContent: 'center', alignItems: 'center' }]}>
                                    {trend === 'rising' && (
                                        <Feather name="trending-up" size={16} color={COLORS.danger} />
                                    )}
                                    {trend === 'falling' && (
                                        <Feather name="trending-down" size={16} color={COLORS.primary} />
                                    )}
                                    {trend === 'stable' && (
                                        <Feather name="minus" size={16} color={COLORS.textMuted} />
                                    )}
                                </View>
                            </View>
                        );
                    })}
                </View>
            </ScrollView>
        </View>
    );
};

// ==========================================
// TAB 3: BEHAVIORAL PROFILE COMPONENT
// ==========================================
const BehavioralTab = ({ data }) => {
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);
    const { behavior } = data;

    if (!behavior || behavior.length === 0) {
        return (
            <View style={styles.emptyChartWrap}>
                <Text style={styles.emptyChartText}>Weekday spending profile is computed dynamically based on transaction logging patterns.</Text>
            </View>
        );
    }

    const busiestDayItem = [...behavior].sort((a, b) => b.amount - a.amount)[0];
    const busiestDay = busiestDayItem ? busiestDayItem.name : 'Unknown';

    return (
        <View style={styles.panelCard}>
            <Text style={styles.panelHeader}>Weekday Spending Profile</Text>
            <Text style={styles.panelSubtitle}>Weekly expenditure behavior mapped by day of the week.</Text>

            <View style={styles.behaviorInsightCard}>
                <Ionicons name="bulb-outline" size={20} color={COLORS.primary} style={{ marginRight: 8 }} />
                <Text style={styles.behaviorInsightText}>
                    Analysis indicates your heaviest outflows occur on <Text style={{ color: COLORS.text, fontWeight: '800' }}>{busiestDay}s</Text>. Setting spending alerts on these days can increase surplus.
                </Text>
            </View>

            {/* Vertical Bar Chart */}
            <View style={{ marginTop: 30, paddingHorizontal: 10 }}>
                <View style={styles.verticalChartRow}>
                    {behavior.map((day, idx) => {
                        const maxVal = Math.max(...behavior.map(d => d.amount), 100);
                        const barHeight = Math.max(10, (day.amount / maxVal) * 120);

                        return (
                            <View key={idx} style={styles.verticalChartCol}>
                                <View style={styles.verticalBarContainer}>
                                    <View style={[styles.verticalBar, { height: barHeight, backgroundColor: COLORS.primary }]} />
                                </View>
                                <Text style={styles.verticalBarLabel}>{day.name.slice(0, 3)}</Text>
                                <Text style={styles.verticalBarValText}>₹{Math.round(day.amount)}</Text>
                            </View>
                        );
                    })}
                </View>
            </View>
        </View>
    );
};

const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 14,
        color: COLORS.textMuted,
        fontSize: 14,
        fontWeight: '600',
    },
    // Header
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: SPACING.lg,
        paddingTop: SPACING.md,
        paddingBottom: SPACING.md,
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
        letterSpacing: -0.5,
    },
    headerSubtitle: {
        fontSize: 10,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    auditIcon: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: COLORS.primaryLight,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(42, 187, 140, 0.2)',
    },

    // Segmented Tabs
    tabsContainer: {
        flexDirection: 'row',
        backgroundColor: COLORS.card,
        padding: 5,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginHorizontal: SPACING.md,
        marginTop: SPACING.md,
        marginBottom: SPACING.xs,
    },
    tabButton: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    activeTabButton: {
        backgroundColor: COLORS.primary,
    },
    tabButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    activeTabButtonText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
    },

    // Scroll View and Card Panels
    scrollContent: {
        padding: SPACING.md,
        paddingBottom: SPACING.xxl * 1.5,
    },
    panelCard: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: SPACING.lg,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginBottom: SPACING.md,
        elevation: 1,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
    },
    panelHeader: {
        fontSize: 16,
        fontWeight: '800',
        color: COLORS.text,
    },
    panelSubtitle: {
        fontSize: 11,
        color: COLORS.textMuted,
        marginTop: 2,
    },

    // Bento KPI Grid
    bentoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: SPACING.xs,
    },
    bentoCard: {
        width: (width - 42) / 2,
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
        elevation: 1,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
    },
    bentoIconContainer: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    bentoRingWrapper: {
        width: 38,
        height: 38,
        marginRight: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    bentoInfo: {
        flex: 1,
    },
    bentoLabel: {
        fontSize: 9,
        fontWeight: 'bold',
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    bentoValue: {
        fontSize: 13,
        fontWeight: '800',
        color: COLORS.text,
        marginTop: 2,
    },

    // Alert Banner
    alertBanner: {
        flexDirection: 'row',
        backgroundColor: 'rgba(226, 125, 96, 0.08)',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(226, 125, 96, 0.18)',
        marginBottom: SPACING.md,
    },
    alertBannerTitle: {
        fontSize: 13,
        fontWeight: 'bold',
        color: COLORS.danger,
    },
    alertBannerText: {
        fontSize: 11,
        color: COLORS.text,
        marginTop: 4,
        lineHeight: 15,
    },

    // Chart Line Node Styles
    chartLabelsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
        paddingHorizontal: 8,
    },
    chartLabelText: {
        fontSize: 9,
        color: COLORS.textMuted,
        fontWeight: 'bold',
    },
    emptyChartWrap: {
        height: 120,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyChartText: {
        color: COLORS.textMuted,
        fontStyle: 'italic',
        fontSize: 12,
        textAlign: 'center',
    },

    // Expense Driver Styles
    expenseRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    iconCircle: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    expenseTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: COLORS.text,
    },
    expenseSubText: {
        fontSize: 10,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    expenseAmount: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.danger,
    },

    // Allocation Progress Bar
    donutContainer: {
        marginTop: 15,
    },
    allocationRow: {
        marginBottom: 12,
    },
    allocHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    allocName: {
        fontSize: 12,
        color: COLORS.text,
        fontWeight: '700',
    },
    allocValue: {
        fontSize: 11,
        color: COLORS.textMuted,
    },
    allocProgressBg: {
        height: 6,
        backgroundColor: COLORS.background,
        borderRadius: 3,
        overflow: 'hidden',
    },
    allocProgressFill: {
        height: '100%',
        borderRadius: 3,
    },

    // Side-by-side Monthly Flow
    sideBySideChartRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        height: 100,
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        paddingBottom: 8,
    },
    sideBySideCol: {
        alignItems: 'center',
        flex: 1,
    },
    barsContainerWrap: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 3,
    },
    sbsBar: {
        width: 10,
        borderRadius: 3,
    },
    sbsLabelText: {
        fontSize: 9,
        color: COLORS.textMuted,
        fontWeight: 'bold',
        marginTop: 6,
    },
    legendRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 20,
        marginTop: 14,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    legendIndicator: {
        width: 10,
        height: 10,
        borderRadius: 3,
        marginRight: 6,
    },
    legendText: {
        fontSize: 10,
        color: COLORS.textMuted,
        fontWeight: '700',
    },

    // Heatmap Matrix Table
    heatmapTable: {
        flexDirection: 'column',
    },
    heatmapRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    heatmapTh: {
        width: 65,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    heatmapThCategory: {
        width: 110,
        paddingLeft: 10,
        alignItems: 'flex-start',
    },
    heatmapThText: {
        fontSize: 10,
        fontWeight: 'bold',
        color: COLORS.textMuted,
        textTransform: 'uppercase',
    },
    heatmapTd: {
        width: 65,
        height: 42,
        alignItems: 'center',
        justifyContent: 'center',
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        borderLeftWidth: 1,
        borderLeftColor: 'rgba(0, 0, 0, 0.02)',
    },
    heatmapTdCategoryText: {
        fontSize: 11,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    heatmapValText: {
        fontSize: 10,
        color: COLORS.text,
        fontWeight: '600',
    },

    // Behavioral Profiles
    behaviorInsightCard: {
        flexDirection: 'row',
        backgroundColor: COLORS.primaryLight,
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(42, 187, 140, 0.18)',
        alignItems: 'center',
    },
    behaviorInsightText: {
        flex: 1,
        fontSize: 12,
        color: COLORS.text,
        lineHeight: 17,
    },
    verticalChartRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        height: 150,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        paddingBottom: 8,
    },
    verticalChartCol: {
        alignItems: 'center',
        flex: 1,
    },
    verticalBarContainer: {
        height: 120,
        justifyContent: 'flex-end',
        alignItems: 'center',
    },
    verticalBar: {
        width: 14,
        borderRadius: 4,
    },
    verticalBarLabel: {
        fontSize: 10,
        color: COLORS.textMuted,
        fontWeight: 'bold',
        marginTop: 6,
    },
    verticalBarValText: {
        fontSize: 8,
        color: COLORS.text,
        fontWeight: '700',
        marginTop: 2,
    },
});

export default AnalystSuiteScreen;
