// src/components/TransactionItem.js
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';

const CATEGORY_STYLES = {
    'Food & Dining': { icon: 'silverware-fork-knife', bg: '#FFF7ED', fg: '#F97316' },
    'Groceries': { icon: 'cart-outline', bg: '#FFFBEB', fg: '#F59E0B' },
    'Housing/Rent': { icon: 'home-variant-outline', bg: '#EEF2FF', fg: '#4F46E5' },
    'Home': { icon: 'home-variant-outline', bg: '#EEF2FF', fg: '#4F46E5' },
    'Shopping': { icon: 'shopping-outline', bg: '#FFF1F2', fg: '#E11D48' },
    'Bills & Utilities': { icon: 'receipt', bg: '#EFF6FF', fg: '#2563EB' },
    'Transportation': { icon: 'car-side', bg: '#FEF2F2', fg: '#EF4444' },
    'Fuel': { icon: 'gas-station', bg: '#FFF7ED', fg: '#F97316' },
    'Travel': { icon: 'car-side', bg: '#FEF2F2', fg: '#EF4444' },
    'Entertainment': { icon: 'gamepad-variant-outline', bg: '#F0FDFA', fg: '#0D9488' },
    'Healthcare': { icon: 'medical-bag', bg: '#FFF1F2', fg: '#E11D48' },
    'Education': { icon: 'school-outline', bg: '#F5F3FF', fg: '#7C3AED' },
    'Income': { icon: 'bank-transfer-in', bg: '#F0FDF4', fg: '#10B981' },
    'Salary': { icon: 'bank-transfer-in', bg: '#F0FDF4', fg: '#10B981' },
    'Investment': { icon: 'piggy-bank-outline', bg: '#F0F9FF', fg: '#0EA5E9' },
    'Savings & Investment': { icon: 'piggy-bank-outline', bg: '#F0F9FF', fg: '#0EA5E9' },
    'Other': { icon: 'tag-outline', bg: '#F9FAFB', fg: '#6B7280' },
};

const TransactionItem = ({ transaction }) => {
    const navigation = useNavigation();
    const isExpense = transaction.type === 'expense' || (transaction.amount < 0);
    const absAmount = Math.abs(transaction.amount || 0);

    const getStyle = () => {
        const cat = transaction.category || 'Other';
        return CATEGORY_STYLES[cat] || (isExpense ? { icon: 'cash-minus', bg: '#FFF0ED', fg: COLORS.danger } : { icon: 'cash-plus', bg: '#F0F9F4', fg: COLORS.success });
    };

    const catStyle = getStyle();

    const formatDate = (dateString) => {
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
            });
        } catch (e) {
            return String(dateString);
        }
    };

    return (
        <TouchableOpacity
            style={styles.container}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('TransactionDetail', { transaction })}
        >
            <View style={styles.left}>
                <View style={[styles.iconContainer, { backgroundColor: catStyle.bg }]}>
                    <MaterialCommunityIcons name={catStyle.icon} size={24} color={catStyle.fg} />
                </View>
                <View>
                    <Text style={styles.title} numberOfLines={1}>
                        {String(transaction.title || transaction.description || transaction.category || 'Untitled')}
                    </Text>
                    <View style={styles.metaRow}>
                        <Text style={styles.date}>{formatDate(transaction.date)}</Text>
                        <View style={styles.dot} />
                        <Text style={styles.accountTag}>{String(transaction.account || 'Zen Balance')}</Text>
                    </View>
                </View>
            </View>
            <View style={styles.right}>
                <Text style={[styles.amount, { color: isExpense ? COLORS.danger : COLORS.success }]}>
                    {isExpense ? '-' : '+'}₹{String(absAmount)}
                </Text>
                <View style={[styles.categoryBadge, { backgroundColor: catStyle.bg }]}>
                    <Text style={[styles.categoryText, { color: catStyle.fg }]}>
                        {String(transaction.category || 'Other')}
                    </Text>
                </View>
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        backgroundColor: COLORS.card,
        borderRadius: 24,
        marginBottom: 12,
        elevation: 10,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.05,
        shadowRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.02)',
    },
    left: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    iconContainer: {
        width: 52,
        height: 52,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
        letterSpacing: -0.3,
        marginBottom: 2,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    date: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    dot: {
        width: 3,
        height: 3,
        borderRadius: 1.5,
        backgroundColor: COLORS.textMuted,
        marginHorizontal: 8,
        opacity: 0.4,
    },
    accountTag: {
        fontSize: 11,
        color: COLORS.primary,
        fontWeight: '700',
        opacity: 0.8,
    },
    right: {
        alignItems: 'flex-end',
        marginLeft: 12,
    },
    amount: {
        fontSize: 17,
        fontWeight: '800',
        letterSpacing: -0.5,
        marginBottom: 6,
    },
    categoryBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    categoryText: {
        fontSize: 10,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
});

export default TransactionItem;
