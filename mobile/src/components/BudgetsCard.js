// src/components/BudgetsCard.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';

const BudgetsCard = ({ month, year }) => {
    const [budgets, setBudgets] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchBudgets = async () => {
            try {
                setLoading(true);
                const res = await api.get('/api/budgets', {
                    params: { month, year }
                });
                if (res.data.success && res.data.data) {
                    setBudgets(res.data.data);
                } else {
                    setBudgets([]);
                }
            } catch (err) {
                console.log('[Budget Fetch Error]:', err.message);
                setBudgets([]);
            } finally {
                setLoading(false);
            }
        };
        fetchBudgets();
    }, [month, year]);

    if (loading) {
        return (
            <View style={styles.card}>
                <ActivityIndicator color={COLORS.primary} />
            </View>
        );
    }

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <Text style={styles.title}>Budgets</Text>
                <MaterialIcons name="track-changes" size={24} color={COLORS.primary} />
            </View>
            <Text style={styles.subtitle}>Spending vs budget for this month</Text>

            <View style={styles.list}>
                {budgets.length === 0 ? (
                    <Text style={styles.emptyText}>No budgets set for this month.</Text>
                ) : (
                    budgets.map((b) => {
                        const spent = b.spent_amount || 0;
                        const limit = b.budget_amount || 0;
                        const pct = limit > 0 ? (spent / limit) * 100 : 0;
                        const isOver = pct > 100;

                        return (
                            <View key={b.category} style={styles.row}>
                                <View style={styles.rowLabel}>
                                    <Text style={styles.categoryName}>{String(b.category)}</Text>
                                    <Text style={styles.amounts}>
                                        ₹{Math.round(spent).toLocaleString()} / ₹{Math.round(limit).toLocaleString()}
                                    </Text>
                                </View>
                                <View style={styles.progressBase}>
                                    <View
                                        style={[
                                            styles.progressFill,
                                            {
                                                width: `${Math.min(100, pct)}%`,
                                                backgroundColor: isOver ? COLORS.danger : COLORS.success
                                            }
                                        ]}
                                    />
                                </View>
                            </View>
                        );
                    })
                )}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.md,
        padding: SPACING.md,
        marginBottom: SPACING.lg,
        borderWidth: 1,
        borderColor: COLORS.border,
        elevation: 2,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    subtitle: {
        fontSize: 12,
        color: COLORS.textMuted,
        marginBottom: SPACING.md,
    },
    list: {
        marginTop: SPACING.sm,
    },
    row: {
        marginBottom: SPACING.md,
    },
    rowLabel: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    categoryName: {
        fontSize: 14,
        color: COLORS.text,
        fontWeight: '500',
    },
    amounts: {
        fontSize: 12,
        color: COLORS.textMuted,
    },
    progressBase: {
        height: 6,
        backgroundColor: '#F0EFEB',
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 3,
    },
    emptyText: {
        fontSize: 14,
        color: COLORS.textMuted,
        textAlign: 'center',
        fontStyle: 'italic',
    },
});

export default BudgetsCard;
