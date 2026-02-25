// src/screens/TransactionDetailScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const CATEGORY_ICONS = {
    'Food & Dining': '🍽️',
    'Shopping': '🛍️',
    'Bills & Utilities': '🧾',
    'Transportation': '🚗',
    'Travel': '✈️',
    'Entertainment': '🎬',
    'Healthcare': '🏥',
    'Education': '🎓',
    'Income': '💰',
    'Salary': '💵',
    'Investment': '📈',
    'Other': '📦',
};

const TransactionDetailScreen = ({ route, navigation }) => {
    const { transaction } = route.params || {};
    const { user } = useAuth();
    const [deleting, setDeleting] = useState(false);

    if (!transaction) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <Text style={styles.errorText}>Transaction data not found.</Text>
            </SafeAreaView>
        );
    }

    const isExpense = transaction.type === 'expense' || (transaction.amount < 0);
    const absAmount = Math.abs(transaction.amount || 0);
    const cat = transaction.category || 'Other';
    const icon = CATEGORY_ICONS[cat] || (isExpense ? '💸' : '💰');

    const formatDate = (dateString) => {
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
            });
        } catch (e) {
            return String(dateString);
        }
    };

    const handleDelete = async () => {
        Alert.alert(
            "Delete Transaction",
            "Are you sure you want to delete this transaction? This action cannot be undone.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                        setDeleting(true);
                        try {
                            const res = await api.delete(`/api/transactions/${transaction.id}`);
                            if (res.data.success) {
                                navigation.goBack();
                            } else {
                                Alert.alert("Error", "Failed to delete transaction.");
                            }
                        } catch (error) {
                            console.log('[Delete Error]:', error.response?.data || error.message);
                            Alert.alert("Error", "Could not delete transaction.");
                        } finally {
                            setDeleting(false);
                        }
                    }
                }
            ]
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.receiptCard}>

                {/* Header Icon */}
                <View style={[styles.iconWrapper, { backgroundColor: isExpense ? '#FFF0ED' : '#F0F9F4' }]}>
                    <Text style={styles.iconText}>{icon}</Text>
                </View>

                {/* Amount */}
                <Text style={[styles.amount, { color: isExpense ? COLORS.danger : COLORS.success }]}>
                    {isExpense ? '-' : '+'}₹{String(absAmount)}
                </Text>

                {/* Title */}
                <Text style={styles.title}>
                    {String(transaction.description || transaction.title || transaction.category || 'Untitled')}
                </Text>

                {/* Separator */}
                <View style={styles.separator} />

                {/* Details Grid */}
                <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Status</Text>
                    <View style={styles.statusBadge}>
                        <Text style={styles.statusText}>Completed</Text>
                    </View>
                </View>

                <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Date</Text>
                    <Text style={styles.detailValue}>{formatDate(transaction.date)}</Text>
                </View>

                <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Category</Text>
                    <Text style={styles.detailValue}>{cat}</Text>
                </View>

                <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Account</Text>
                    <Text style={styles.detailValue}>{String(transaction.account || 'Zen Balance')}</Text>
                </View>

            </View>

            {/* Action Buttons */}
            <View style={styles.actionContainer}>
                <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => navigation.navigate('AddTransaction', { transaction })}
                    disabled={deleting}
                >
                    <MaterialIcons name="edit" size={20} color={COLORS.primary} style={{ marginRight: 8 }} />
                    <Text style={styles.editButtonText}>Edit Details</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={handleDelete}
                    disabled={deleting}
                >
                    {deleting ? (
                        <ActivityIndicator size="small" color={COLORS.danger} />
                    ) : (
                        <>
                            <MaterialIcons name="delete-outline" size={20} color={COLORS.danger} style={{ marginRight: 8 }} />
                            <Text style={styles.deleteButtonText}>Delete</Text>
                        </>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
        padding: SPACING.lg,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.background,
    },
    errorText: {
        color: COLORS.textMuted,
        fontSize: 16,
    },
    receiptCard: {
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.xl,
        alignItems: 'center',
        elevation: 10,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.05,
        shadowRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.02)',
        marginBottom: SPACING.xl,
        marginTop: SPACING.lg,
    },
    iconWrapper: {
        width: 80,
        height: 80,
        borderRadius: 40,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.lg,
        marginTop: -SPACING.xl - 40, // Pull it up over the edge of the card
        elevation: 5,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        borderWidth: 4,
        borderColor: COLORS.background,
    },
    iconText: {
        fontSize: 36,
    },
    amount: {
        fontSize: 36,
        fontWeight: '800',
        letterSpacing: -1,
        marginBottom: SPACING.xs,
    },
    title: {
        fontSize: 18,
        fontWeight: '600',
        color: COLORS.textMuted,
        marginBottom: SPACING.xl,
    },
    separator: {
        height: 1,
        backgroundColor: COLORS.border,
        width: '100%',
        marginBottom: SPACING.lg,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginBottom: SPACING.md,
    },
    detailLabel: {
        fontSize: 15,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    detailValue: {
        fontSize: 15,
        color: COLORS.text,
        fontWeight: '600',
    },
    statusBadge: {
        backgroundColor: '#E8F5E9',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusText: {
        color: '#2E7D32',
        fontSize: 13,
        fontWeight: '700',
    },
    actionContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: SPACING.md,
    },
    editButton: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: '#F0F9F4',
        paddingVertical: SPACING.md,
        borderRadius: BORDER_RADIUS.md,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(57, 181, 74, 0.2)',
    },
    editButtonText: {
        color: COLORS.primary,
        fontWeight: 'bold',
        fontSize: 16,
    },
    deleteButton: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: '#FFF0ED',
        paddingVertical: SPACING.md,
        borderRadius: BORDER_RADIUS.md,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.2)',
    },
    deleteButtonText: {
        color: COLORS.danger,
        fontWeight: 'bold',
        fontSize: 16,
    },
});

export default TransactionDetailScreen;
