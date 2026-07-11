import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Text as SvgText, G } from 'react-native-svg';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import Skeleton from '../components/Skeleton';

// Sky Blue Theme Defines
const COLORS = {
    get background() { return global.isDarkMode ? '#1A1F1C' : '#FFFFFF'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E293B'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#64748B'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E2E8F0'; },
    primary: '#3B82F6',
    get primaryLight() { return global.isDarkMode ? 'rgba(59,130,246,0.15)' : '#EFF6FF'; },
    get primarySoft() { return global.isDarkMode ? 'rgba(59,130,246,0.12)' : '#DBEAFE'; },
    success: '#10B981',
    get successLight() { return global.isDarkMode ? 'rgba(16,185,129,0.15)' : '#ECFDF5'; },
    warning: '#F59E0B',
    get warningLight() { return global.isDarkMode ? 'rgba(245,158,11,0.15)' : '#FFFBEB'; },
    danger: '#EF4444',
    get dangerLight() { return global.isDarkMode ? 'rgba(239,68,68,0.15)' : '#FEF2F2'; },
    get heroCard() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get heroBorder() { return global.isDarkMode ? '#323E37' : '#E0EEFC'; }
};
const SPACING = { sm: 8, md: 16, lg: 20, xl: 24, xxl: 32 };

const InsightsSkeleton = () => {
    const s = useMemo(() => getStyles(), [global.isDarkMode]);
    return (
        <ScrollView style={{ flex: 1, padding: SPACING.md }} showsVerticalScrollIndicator={false}>
            {/* Health Score Card Skeleton */}
            <View style={[s.heroCard, { alignItems: 'center' }]}>
                <Skeleton width={160} height={16} style={{ marginBottom: 20 }} />
                <View style={{ justifyContent: 'center', alignItems: 'center', marginBottom: 20 }}>
                    <Skeleton width={140} height={140} borderRadius={70} />
                </View>
                <Skeleton width="90%" height={14} style={{ marginBottom: 8 }} />
                <Skeleton width="60%" height={14} style={{ marginBottom: 16 }} />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Skeleton width={100} height={28} borderRadius={14} />
                    <Skeleton width={120} height={28} borderRadius={14} />
                </View>
            </View>

            {/* Smart Recommendations Section Header */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 12 }}>
                <Skeleton width={150} height={20} />
            </View>

            {/* Smart Recommendations Cards */}
            {[1, 2, 3].map(i => (
                <View key={i} style={[s.card, { flexDirection: 'row', alignItems: 'flex-start' }]}>
                    <Skeleton width={36} height={36} borderRadius={18} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1 }}>
                        <Skeleton width="40%" height={14} style={{ marginBottom: 8 }} />
                        <Skeleton width="95%" height={12} style={{ marginBottom: 6 }} />
                        <Skeleton width="85%" height={12} />
                    </View>
                </View>
            ))}
        </ScrollView>
    );
};

const InsightsScreen = ({ navigation }) => {
    const { user } = useAuth();
    const styles = useMemo(() => getStyles(), [global.isDarkMode]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [data, setData] = useState(null);

    const fetchInsights = useCallback(async () => {
        if (!user) return;
        try {
            const userId = String(user);
            const res = await api.get(`/api/transactions/ai-insights/${userId}`);
            if (res.data.success) {
                setData(res.data.data);
            }
        } catch (err) {
            console.log('[API Error]:', err?.response?.data || err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        fetchInsights();
    }, [fetchInsights]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchInsights();
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerIconBtn}>
                        <Feather name="arrow-left" size={20} color={COLORS.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>AI Insights</Text>
                    <TouchableOpacity style={styles.headerIconBtn}>
                        <Feather name="aperture" size={20} color={COLORS.text} />
                    </TouchableOpacity>
                </View>
                <InsightsSkeleton />
            </SafeAreaView>
        );
    }

    if (!data) return null;

    const { health, smartRecommendations, upcomingCashflow, spendingBreakdown, deeperInsights, actionPlan } = data;

    // Health Score Graphic Helpers
    const radius = 60;
    const strokeWidth = 14;
    const circumference = 2 * Math.PI * radius;
    const progressFill = (health.score / 100) * circumference;
    const strokeDashoffset = circumference - progressFill;

    // Dynamic Inner Pie Helpers
    const innerPieRadius = (radius - strokeWidth / 2) / 2; // (60 - 7) / 2 = 26.5
    const innerPieCircumference = 2 * Math.PI * innerPieRadius;
    const innerPieDashoffset = innerPieCircumference - (health.score / 100) * innerPieCircumference;

    // Donut Chart Helpers
    let pieOffset = 0;
    const pieRadius = 110 / 4; // 27.5
    const pieCircumference = 2 * Math.PI * pieRadius;

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerIconBtn}>
                    <Feather name="arrow-left" size={20} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>AI Insights</Text>
                <TouchableOpacity style={styles.headerIconBtn}>
                    <Feather name="aperture" size={20} color={COLORS.text} />
                </TouchableOpacity>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
            >
                {/* 1. HERO SCORE CARD */}
                <View style={styles.heroCard}>
                    <Text style={styles.heroTitle}>Financial Health Score</Text>

                    <View style={styles.gaugeContainer}>
                        <Svg width={160} height={160} viewBox="0 0 160 160">
                            {/* Inner Dynamic Pie Fill (Transparent Green) */}
                            <Circle
                                cx="80" cy="80" r={innerPieRadius}
                                stroke="rgba(16, 185, 129, 0.12)" strokeWidth={innerPieRadius * 2} fill="transparent"
                                strokeDasharray={innerPieCircumference}
                                strokeDashoffset={innerPieDashoffset}
                                transform="rotate(-90 80 80)"
                            />
                            {/* Background Track (Faint Green) */}
                            <Circle
                                cx="80" cy="80" r={radius}
                                stroke="rgba(16, 185, 129, 0.15)" strokeWidth={strokeWidth} fill="transparent"
                            />
                            {/* Progress Ring (Solid Green) */}
                            <Circle
                                cx="80" cy="80" r={radius}
                                stroke={COLORS.success} strokeWidth={strokeWidth} fill="transparent"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                strokeLinecap="butt"
                                transform="rotate(-90 80 80)"
                            />
                        </Svg>
                        <View style={styles.gaugeInner}>
                            <Text style={styles.gaugeScore}>{health.score}</Text>
                            <Text style={styles.gaugeStatus}>{health.status}</Text>
                        </View>
                    </View>

                    <Text style={styles.insightText}>
                        {health.messagePrefix}
                        <Text style={{ color: COLORS.success, fontWeight: '700' }}>{health.highlight}</Text>
                        {health.messageSuffix}
                    </Text>

                    <View style={styles.pillRow}>
                        <View style={[styles.pill, { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primarySoft }]}>
                            <Text style={[styles.pillText, { color: COLORS.textMuted }]}>{health.runway}</Text>
                        </View>
                        <View style={[styles.pill, { backgroundColor: COLORS.successLight, borderColor: '#D1FAE5' }]}>
                            <Text style={[styles.pillText, { color: COLORS.success }]}>Debt-to-income: {health.debtToIncome}</Text>
                        </View>
                    </View>
                </View>

                {/* 2. SMART RECOMMENDATIONS */}
                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Smart Recommendations</Text>
                    <Text style={styles.poweredByText}>Powered by AI</Text>
                </View>
                {smartRecommendations.map((rec, idx) => {
                    const isWarning = rec.type === 'warning';
                    const isOpp = rec.type === 'opportunity';
                    const iconColor = isWarning ? COLORS.warning : (isOpp ? COLORS.success : COLORS.primary);
                    const iconBg = isWarning ? COLORS.warningLight : (isOpp ? COLORS.successLight : COLORS.primaryLight);

                    return (
                        <View key={idx} style={styles.card}>
                            <View style={styles.recHeader}>
                                <View style={[styles.recIconWrap, { backgroundColor: iconBg }]}>
                                    <Feather name={rec.icon} size={20} color={iconColor} />
                                </View>
                                <View style={styles.recTextWrap}>
                                    <Text style={styles.recTitle}>{rec.title}</Text>
                                    <Text style={styles.recMsg}>{rec.message}</Text>
                                </View>
                            </View>

                            {rec.buttonType === 'solid_dual' ? (
                                <View style={styles.dualBtnRow}>
                                    <TouchableOpacity style={[styles.actionBtn, styles.btnSolid, { flex: 1, marginRight: 8 }]}>
                                        <Text style={[styles.actionBtnText, styles.textWhite]}>{rec.buttonText}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={[styles.actionBtn, styles.btnOutline, { flex: 1, marginLeft: 8 }]}>
                                        <Text style={[styles.actionBtnText, styles.textMuted]}>{rec.secondButtonText}</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <View style={{ alignItems: 'flex-start' }}>
                                    <TouchableOpacity style={[styles.actionBtn, rec.buttonType === 'solid' ? styles.btnSolid : styles.btnOutline, { paddingHorizontal: 20 }]}>
                                        <Text style={[styles.actionBtnText, rec.buttonType === 'solid' ? styles.textWhite : styles.textDark]}>{rec.buttonText}</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    )
                })}

                {/* 3. UPCOMING CASHFLOW */}
                <Text style={[styles.sectionTitle, { marginTop: SPACING.md }]}>Upcoming Cashflow</Text>
                <View style={[styles.card, { paddingBottom: 24 }]}>
                    <View style={styles.chartContainer}>
                        {upcomingCashflow.chart.map((tick, i) => (
                            <View key={i} style={styles.barCol}>
                                {tick.isToday && (
                                    <View style={styles.tooltipBox}>
                                        <Text style={styles.tooltipText} numberOfLines={1}>Today</Text>
                                        <View style={styles.tooltipTriangle} />
                                    </View>
                                )}
                                <View style={[
                                    styles.barFill,
                                    { height: tick.value, backgroundColor: tick.isToday ? COLORS.primary : (i === 3 ? '#FEC0CA' : COLORS.primarySoft) }
                                ]} />
                                <Text style={[styles.barLabel, tick.isToday && { fontWeight: '700', color: COLORS.text }]}>{tick.label}</Text>
                            </View>
                        ))}
                    </View>
                    <View style={styles.cashFlowNumbers}>
                        <Text style={styles.cfText}>Predicted inflow: <Text style={{ color: COLORS.success, fontWeight: '700' }}>{upcomingCashflow.predictedInflow}</Text></Text>
                        <Text style={styles.cfText}> Predicted outflow: <Text style={{ color: COLORS.danger, fontWeight: '700' }}>{upcomingCashflow.predictedOutflow}</Text></Text>
                    </View>
                    <View style={styles.alertBox}>
                        <Feather name="info" size={16} color={COLORS.danger} style={{ marginRight: 8, marginTop: 2 }} />
                        <Text style={styles.alertText}>{upcomingCashflow.warningMessage}</Text>
                    </View>
                </View>

                {/* 4. SPENDING BREAKDOWN */}
                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Spending Breakdown</Text>
                    <Text style={styles.poweredByText}>This month</Text>
                </View>
                <View style={[styles.card, styles.rowCard]}>
                    <Svg width={110} height={110} viewBox="0 0 110 110">
                        {spendingBreakdown.reduce((sum, item) => sum + item.percent, 0) === 0 && (
                            <Circle cx="55" cy="55" r={pieRadius} fill="transparent" stroke={COLORS.border} strokeWidth={55} />
                        )}
                        {spendingBreakdown.map((item, idx) => {
                            if (item.percent <= 0) return null;
                            const gap = spendingBreakdown.reduce((sum, i) => sum + (i.percent > 0 ? 1 : 0), 0) > 1 ? 3 : 0;
                            const sliceLength = (item.percent / 100) * pieCircumference;
                            const strokeDasharray = `${Math.max(0, sliceLength - gap)} ${pieCircumference}`;
                            const strokeDashoffset = -((pieOffset / 100) * pieCircumference);
                            pieOffset += item.percent;
                            return (
                                <Circle key={idx}
                                    cx="55" cy="55" r={pieRadius}
                                    fill="transparent"
                                    stroke={item.color}
                                    strokeWidth={55}
                                    strokeDasharray={strokeDasharray}
                                    strokeDashoffset={strokeDashoffset}
                                    transform="rotate(-90 55 55)"
                                />
                            )
                        })}
                    </Svg>
                    <View style={styles.breakdownList}>
                        {spendingBreakdown.map((item, idx) => (
                            <View key={idx} style={styles.breakdownRow}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                                    <Text style={styles.catName}>{item.category}</Text>
                                    <Text style={styles.catAmt}>{item.amount}</Text>
                                </View>
                                <View style={styles.progressBarBg}>
                                    <View style={[styles.progressBarFill, { width: `${item.percent}%`, backgroundColor: item.color }]} />
                                </View>
                            </View>
                        ))}
                    </View>
                </View>

                {/* 5. DEEPER AI INSIGHTS */}
                <Text style={styles.sectionTitle}>Deeper AI Insights</Text>
                <View style={styles.card}>
                    {deeperInsights.map((d, index) => {
                        let dotColor = COLORS.primary;
                        if (d.type === 'success') dotColor = COLORS.success;
                        if (d.type === 'warning') dotColor = COLORS.warning;
                        if (d.type === 'danger') dotColor = COLORS.danger;

                        return (
                            <View key={index} style={styles.bulletRow}>
                                <View style={[styles.bulletDot, { backgroundColor: dotColor }]} />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.bulletTitle}>{d.title}</Text>
                                    <Text style={styles.bulletDesc}>{d.text}</Text>
                                </View>
                            </View>
                        )
                    })}
                </View>

                {/* 6. ACTION PLAN */}
                <Text style={styles.sectionTitle}>This Week's Action Plan</Text>
                <View style={[styles.card, { paddingTop: SPACING.xl }]}>
                    <Text style={styles.actionPlanSub}>3 high-impact steps suggested by AI</Text>
                    {actionPlan.map((ap, i) => (
                        <View key={i} style={styles.bulletRow}>
                            <View style={[styles.bulletDot, { backgroundColor: ap.dotColor, marginTop: 6 }]} />
                            <Text style={styles.actionPlanText}>{ap.text}</Text>
                        </View>
                    ))}

                    <View style={styles.actionFooter}>
                        <Text style={styles.actionFooterText}>You can edit or snooze steps anytime.</Text>
                        <TouchableOpacity><Text style={styles.actionFooterLink}>View all</Text></TouchableOpacity>
                    </View>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
};

// Styles
const getStyles = () => StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },

    // Header
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: SPACING.xl, paddingVertical: SPACING.md,
        backgroundColor: COLORS.background
    },
    headerIconBtn: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: COLORS.card,
        borderWidth: 1, borderColor: COLORS.border,
        justifyContent: 'center', alignItems: 'center'
    },
    headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },

    scrollContent: { paddingHorizontal: SPACING.md, paddingBottom: 60 },

    // Hero Score Card
    heroCard: {
        backgroundColor: COLORS.heroCard,
        borderRadius: 16,
        padding: SPACING.xl,
        alignItems: 'center',
        borderWidth: 1, borderColor: COLORS.heroBorder,
        marginBottom: SPACING.xl, marginTop: SPACING.sm
    },
    heroTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textMuted, marginBottom: 12 },
    gaugeContainer: { position: 'relative', alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.md },
    gaugeInner: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
    gaugeScore: { fontSize: 36, fontWeight: '800', color: COLORS.text, letterSpacing: -1 },
    gaugeStatus: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted, marginTop: -2 },
    insightText: { fontSize: 14, color: COLORS.text, textAlign: 'center', lineHeight: 20, marginBottom: SPACING.lg },
    pillRow: { flexDirection: 'row', gap: 10 },
    pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1 },
    pillText: { fontSize: 11, fontWeight: '600' },

    // Section Headers
    sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: SPACING.md },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.sm },
    poweredByText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '500' },

    // Cards
    card: {
        backgroundColor: COLORS.card,
        borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
        padding: SPACING.lg, marginBottom: SPACING.md
    },
    rowCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 24 },

    // Recommendations
    recHeader: { flexDirection: 'row', marginBottom: SPACING.md },
    recIconWrap: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    recTextWrap: { flex: 1 },
    recTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
    recMsg: { fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },
    actionBtn: { paddingVertical: 10, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
    btnSolid: { backgroundColor: COLORS.primary },
    btnOutline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#CBD5E1' },
    textWhite: { color: '#FFF' },
    textDark: { color: COLORS.text },
    textMuted: { color: COLORS.textMuted },
    actionBtnText: { fontSize: 13, fontWeight: '700' },
    dualBtnRow: { flexDirection: 'row' },

    // Cashflow
    chartContainer: {
        flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end',
        height: 120, borderBottomWidth: 1, borderBottomColor: COLORS.border, borderBottomStyle: 'dashed',
        paddingBottom: 8, marginBottom: 16
    },
    barCol: { alignItems: 'center', width: 40 },
    barFill: { width: 20, borderRadius: 4, marginBottom: 8 },
    barLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '500' },
    tooltipBox: {
        position: 'absolute', top: -28,
        backgroundColor: COLORS.primary, paddingHorizontal: 6, paddingVertical: 2,
        borderRadius: 4, alignItems: 'center', minWidth: 42, zIndex: 10
    },
    tooltipText: { color: '#FFF', fontSize: 9, fontWeight: '700' },
    tooltipTriangle: {
        position: 'absolute', bottom: -3,
        width: 0, height: 0, backgroundColor: 'transparent', borderStyle: 'solid',
        borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 4,
        borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: COLORS.primary,
        alignSelf: 'center'
    },
    cashFlowNumbers: { flexDirection: 'row', justifyContent: 'center', marginBottom: SPACING.md },
    cfText: { fontSize: 11, color: COLORS.textMuted, marginHorizontal: 4 },
    alertBox: { flexDirection: 'row', backgroundColor: COLORS.dangerLight, padding: 12, borderRadius: 8 },
    alertText: { fontSize: 11, color: COLORS.text, flex: 1, lineHeight: 16 },

    // Breakdown
    breakdownList: { flex: 1, marginLeft: SPACING.xl },
    breakdownRow: { marginBottom: 14 },
    catName: { fontSize: 13, color: COLORS.text, fontWeight: '600' },
    catAmt: { fontSize: 13, color: COLORS.text, fontWeight: '800' },
    progressBarBg: { height: 6, backgroundColor: COLORS.primarySoft, borderRadius: 3, overflow: 'hidden' },
    progressBarFill: { height: 6, borderRadius: 3 },

    // Deeper Insights & Action Plan
    bulletRow: { flexDirection: 'row', marginBottom: SPACING.md },
    bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 5, marginRight: 10 },
    bulletTitle: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginBottom: 2 },
    bulletDesc: { fontSize: 11, color: COLORS.textMuted, lineHeight: 16 },
    actionPlanSub: { fontSize: 11, color: COLORS.textMuted, marginBottom: 16 },
    actionPlanText: { fontSize: 12, color: COLORS.text, lineHeight: 18, flex: 1 },
    actionFooter: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: SPACING.md, marginTop: SPACING.sm
    },
    actionFooterText: { fontSize: 11, color: COLORS.textMuted },
    actionFooterLink: { fontSize: 12, color: COLORS.primary, fontWeight: '700' },
});

export default InsightsScreen;
