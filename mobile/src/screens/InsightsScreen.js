import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const InsightsScreen = ({ route }) => {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Data states
    const [summary, setSummary] = useState(null);
    const [categories, setCategories] = useState([]);
    const [dailySpending, setDailySpending] = useState([]);

    const passedMonth = route.params?.month || new Date().getMonth() + 1;
    const passedYear = route.params?.year || new Date().getFullYear();

    const fetchInsights = useCallback(async () => {
        if (!user) return;
        try {
            const userId = String(user);
            const params = { month: passedMonth, year: passedYear };

            const [sumRes, catRes, dailyRes] = await Promise.all([
                api.get(`/api/transactions/monthly_summary/${userId}`, { params }),
                api.get(`/api/transactions/category_distribution/${userId}`, { params }),
                api.get(`/api/transactions/analytics/daily-spending/${userId}`, { params })
            ]);

            if (sumRes.data.success) setSummary(sumRes.data.data);
            if (catRes.data.success) setCategories(catRes.data.data);
            if (dailyRes.data.success) setDailySpending(dailyRes.data.data);

        } catch (err) {
            console.log('[Insights Fetch Error]:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, passedMonth, passedYear]);

    useEffect(() => {
        fetchInsights();
    }, [fetchInsights]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchInsights();
    };

    // --- AI Insight Generators ---

    const generatePaceInsight = () => {
        if (!summary || !dailySpending || dailySpending.length === 0) return null;

        const now = new Date();
        const daysInMonth = new Date(passedYear, passedMonth, 0).getDate();
        const currentDay = (now.getMonth() + 1 === passedMonth && now.getFullYear() === passedYear)
            ? now.getDate()
            : daysInMonth; // If viewing past month, use full days

        const totalExpenses = Math.abs(summary.totalExpenses || 0);
        const totalIncome = summary.totalIncome || 0;

        if (totalIncome === 0) {
            return {
                title: "Income Missing",
                text: "We don't see any income for this month yet. Tracking your income helps us calculate your safe spending limits.",
                icon: "warning",
                color: COLORS.danger
            };
        }

        const idealDailyPace = totalIncome / daysInMonth;
        const actualDailyPace = totalExpenses / currentDay;

        if (actualDailyPace > idealDailyPace * 1.2) {
            return {
                title: "High Spending Pace",
                text: `You are spending ~₹${Math.round(actualDailyPace).toLocaleString()}/day. At this rate, you may exceed your monthly income. Consider slowing down on non-essentials.`,
                icon: "trending-up",
                color: COLORS.danger
            };
        } else if (actualDailyPace < idealDailyPace * 0.8) {
            return {
                title: "Great Saving Pace",
                text: `You are spending ~₹${Math.round(actualDailyPace).toLocaleString()}/day, well below your income. You are on track to save a significant amount this month!`,
                icon: "trending-down",
                color: COLORS.success
            };
        } else {
            return {
                title: "Steady Pace",
                text: "Your daily spending is perfectly aligned with your monthly income. Keep up the balanced habits.",
                icon: "trending-flat",
                color: COLORS.primary
            };
        }
    };

    const generateCategoryInsight = () => {
        if (!categories || categories.length === 0 || !summary) return null;

        const totalExpenses = Math.abs(summary.totalExpenses || 0);
        if (totalExpenses === 0) return null;

        // Find top expense category
        const sortedDesc = [...categories].sort((a, b) => b.total - a.total);
        const topCat = sortedDesc[0];

        const pct = (topCat.total / totalExpenses) * 100;

        if (pct > 40) {
            return {
                title: "Category Alert",
                text: `Your biggest expense is ${topCat.category}, taking up ${pct.toFixed(0)}% of your total spending (₹${topCat.total.toLocaleString()}). Try analyzing this category for potential savings.`,
                icon: "pie-chart",
                color: "#E88D67" // Orange
            };
        } else {
            return {
                title: "Diversified Spending",
                text: `Your top category is ${topCat.category} at ${pct.toFixed(0)}%. Your spending is well-diversified across multiple areas.`,
                icon: "dashboard-customize",
                color: COLORS.primary
            };
        }
    };

    const generateSavingsInsight = () => {
        if (!summary) return null;
        const income = summary.totalIncome || 0;
        const expenses = Math.abs(summary.totalExpenses || 0);
        const saved = income - expenses;

        if (income === 0) return null;

        const maxSavingPotential = income * 0.30; // 30% rule of thumb

        if (saved > maxSavingPotential) {
            return {
                title: "Super Saver",
                text: `You've retained over 30% of your income! Consider transferring ₹${saved.toLocaleString()} into your Goals or Investments to maximize wealth generation.`,
                icon: "workspace-premium",
                color: "#D4AF37" // Gold
            };
        } else if (saved > 0) {
            return {
                title: "Surplus Detected",
                text: `You have ₹${saved.toLocaleString()} unspent. Even moving 10% of this into savings can snowball your wealth over time thanks to compound interest.`,
                icon: "savings",
                color: COLORS.success
            };
        } else {
            return {
                title: "Deficit Warning",
                text: `You spent ₹${Math.abs(saved).toLocaleString()} more than you earned this month. To rebuild your buffer, scrutinize your auto-subscriptions and dining expenses next month.`,
                icon: "account-balance-wallet",
                color: COLORS.danger
            };
        }
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </SafeAreaView>
        );
    }

    const insights = [
        generatePaceInsight(),
        generateCategoryInsight(),
        generateSavingsInsight()
    ].filter(Boolean);

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            >
                {/* Hero Header */}
                <View style={styles.heroSection}>
                    <View style={styles.proBadgeContainer}>
                        <MaterialIcons name="auto-awesome" size={14} color="#D4AF37" />
                        <Text style={styles.proBadgeText}>AI INSIGHTS</Text>
                    </View>
                    <Text style={styles.heroTitle}>Smart Analysis</Text>
                    <Text style={styles.heroSubtitle}>Personalized breakdown of your habits</Text>
                </View>

                {/* Insights List */}
                <View style={styles.listContainer}>
                    {insights.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="lightbulb-outline" size={48} color={COLORS.border} />
                            <Text style={styles.emptyText}>Not enough data to generate insights yet.</Text>
                            <Text style={styles.emptySubtext}>Log more transactions to unlock AI analysis.</Text>
                        </View>
                    ) : (
                        insights.map((insight, index) => (
                            <View key={index} style={styles.insightCard}>
                                <View style={styles.cardHeader}>
                                    <View style={[styles.iconBox, { backgroundColor: `${insight.color}15` }]}>
                                        <MaterialIcons name={insight.icon} size={24} color={insight.color} />
                                    </View>
                                    <Text style={styles.cardTitle}>{insight.title}</Text>
                                </View>
                                <Text style={styles.cardText}>{insight.text}</Text>
                            </View>
                        ))
                    )}
                </View>

                <View style={styles.infoBox}>
                    <MaterialIcons name="verified-user" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                    <Text style={styles.infoText}>These insights run locally on your device to protect your privacy.</Text>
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
    scrollContent: {
        paddingBottom: SPACING.xxl * 2,
    },
    // Hero Styles
    heroSection: {
        paddingVertical: SPACING.xxl,
        paddingHorizontal: SPACING.xl,
        backgroundColor: '#1A362B', // Premium dark green
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        elevation: 15,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 15 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        marginBottom: SPACING.xl,
    },
    proBadgeContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 175, 55, 0.15)',
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
        marginBottom: SPACING.md,
    },
    proBadgeText: {
        color: '#D4AF37',
        fontSize: 10,
        fontWeight: '900',
        marginLeft: 6,
        letterSpacing: 1.5,
    },
    heroTitle: {
        fontSize: 32,
        fontWeight: 'bold',
        color: 'white',
        letterSpacing: -0.5,
        marginBottom: 8,
    },
    heroSubtitle: {
        fontSize: 15,
        color: 'rgba(255,255,255,0.7)',
        fontWeight: '500',
    },
    // List Styles
    listContainer: {
        paddingHorizontal: SPACING.lg,
    },
    insightCard: {
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.lg,
        marginBottom: SPACING.md,
        elevation: 4,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.md,
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
        flex: 1,
    },
    cardText: {
        fontSize: 15,
        color: COLORS.textMuted,
        lineHeight: 24,
    },

    // Empty & Info
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: SPACING.xxl,
    },
    emptyText: {
        marginTop: SPACING.md,
        color: COLORS.text,
        fontWeight: 'bold',
        fontSize: 16,
    },
    emptySubtext: {
        marginTop: 4,
        color: COLORS.textMuted,
        fontSize: 14,
    },
    infoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: SPACING.xl,
        paddingHorizontal: SPACING.xl,
    },
    infoText: {
        color: COLORS.textMuted,
        fontSize: 12,
    },
});

export default InsightsScreen;
