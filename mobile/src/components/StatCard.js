import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';

const StatCard = ({ label, value, color = COLORS.primary, icon = 'trending-up' }) => {
    return (
        <View style={[styles.card, { backgroundColor: color == COLORS.success ? '#F4FAF7' : color == COLORS.danger ? '#FEF6F5' : COLORS.card }]}>
            <View style={styles.topRow}>
                <View style={[styles.iconContainer, { backgroundColor: color + '15' }]}>
                    <MaterialIcons name={icon} size={20} color={color} />
                </View>
                <View style={[styles.trendBadge, { backgroundColor: color + '10' }]}>
                    <MaterialIcons name={color === COLORS.success ? 'arrow-upward' : 'arrow-downward'} size={12} color={color} />
                    <Text style={[styles.trendText, { color }]}>Active</Text>
                </View>
            </View>
            <View style={styles.textContainer}>
                <Text style={styles.label}>{String(label || '')}</Text>
                <Text style={[styles.value, { color: COLORS.text }]}>{String(value || '0')}</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        borderRadius: 24,
        padding: 20,
        width: '48%',
        flexDirection: 'column',
        alignItems: 'flex-start',
        marginBottom: SPACING.md,
        // Premium Diffuse Shadow
        elevation: 12,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.06,
        shadowRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.02)',
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginBottom: 16,
    },
    iconContainer: {
        width: 42,
        height: 42,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    trendBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 10,
    },
    trendText: {
        fontSize: 10,
        fontWeight: '800',
        marginLeft: 2,
        textTransform: 'uppercase',
    },
    textContainer: {
        width: '100%',
    },
    label: {
        fontSize: 11,
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontWeight: '700',
        marginBottom: 6,
    },
    value: {
        fontSize: 22,
        fontWeight: 'bold',
        letterSpacing: -0.5,
    },
});

export default StatCard;
