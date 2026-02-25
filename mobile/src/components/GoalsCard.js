// src/components/GoalsCard.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';

const GoalsCard = () => {
    const [goals, setGoals] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchGoals = async () => {
            try {
                const res = await api.get('/api/goals');
                if (res.data.success && res.data.data) {
                    setGoals(res.data.data);
                }
            } catch (err) {
                console.log('[Goals Fetch Error]:', err.message);
            } finally {
                setLoading(false);
            }
        };
        fetchGoals();
    }, []);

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
                <Text style={styles.title}>Savings Goals</Text>
                <MaterialIcons name="stars" size={24} color="#FFD700" />
            </View>

            <View style={styles.list}>
                {goals.length === 0 ? (
                    <Text style={styles.emptyText}>No active savings goals.</Text>
                ) : (
                    goals.map((g) => {
                        const current = g.current_amount || 0;
                        const target = g.target_amount || 0;
                        const pct = g.progress_pct || (target > 0 ? (current / target) * 100 : 0);

                        return (
                            <View key={g.id || g.name} style={styles.goalRow}>
                                <View style={styles.rowLabel}>
                                    <Text style={styles.goalName}>{String(g.name)}</Text>
                                    <Text style={styles.amounts}>
                                        ₹{Math.round(current).toLocaleString()} / ₹{Math.round(target).toLocaleString()}
                                    </Text>
                                </View>
                                <View style={styles.progressBase}>
                                    <View
                                        style={[
                                            styles.progressFill,
                                            { width: `${Math.min(100, pct)}%` }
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
        marginBottom: SPACING.md,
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
    list: {
        marginTop: 4,
    },
    goalRow: {
        marginBottom: SPACING.md,
    },
    rowLabel: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    goalName: {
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
        backgroundColor: COLORS.primary,
        borderRadius: 3,
    },
    emptyText: {
        fontSize: 14,
        color: COLORS.textMuted,
        textAlign: 'center',
        paddingVertical: 10,
    },
});

export default GoalsCard;
