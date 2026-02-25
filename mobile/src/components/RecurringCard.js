// src/components/RecurringCard.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';

const RecurringCard = () => {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchRecurring = async () => {
            try {
                const res = await api.get('/api/recurring');
                if (res.data.success && res.data.data) {
                    setItems(res.data.data.filter(r => r.is_active));
                }
            } catch (err) {
                console.log('[Recurring Fetch Error]:', err.message);
            } finally {
                setLoading(false);
            }
        };
        fetchRecurring();
    }, []);

    const formatDate = (d) => {
        if (!d) return '';
        const date = new Date(d);
        return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    };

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
                <Text style={styles.title}>Recurring</Text>
                <MaterialIcons name="autorenew" size={24} color={COLORS.primary} />
            </View>
            <Text style={styles.subtitle}>Upcoming subscriptions</Text>

            <View style={styles.list}>
                {items.length === 0 ? (
                    <Text style={styles.emptyText}>No active recurring payments.</Text>
                ) : (
                    items.map((r) => (
                        <View key={r.id} style={styles.row}>
                            <View style={styles.rowMain}>
                                <Text style={styles.desc}>{String(r.description)}</Text>
                                <Text style={styles.amount}>
                                    ₹{Math.abs(r.amount).toLocaleString()}
                                </Text>
                            </View>
                            <View style={styles.rowMeta}>
                                <Text style={styles.metaText}>{r.category} • {r.frequency}</Text>
                                <Text style={styles.metaText}>Next: {formatDate(r.next_date)}</Text>
                            </View>
                        </View>
                    ))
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
        marginTop: 4,
    },
    row: {
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#F0EFEB',
    },
    rowMain: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    desc: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    amount: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.primary,
    },
    rowMeta: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    metaText: {
        fontSize: 11,
        color: COLORS.textMuted,
    },
    emptyText: {
        fontSize: 14,
        color: COLORS.textMuted,
        textAlign: 'center',
        paddingVertical: 10,
    },
});

export default RecurringCard;
