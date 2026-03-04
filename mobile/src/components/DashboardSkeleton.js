import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Skeleton from './Skeleton';
import { SPACING } from '../theme/theme';

const { width } = Dimensions.get('window');

const DashboardSkeleton = () => {
    return (
        <View style={styles.container}>
            {/* Hero Card Skeleton */}
            <Skeleton
                width="100%"
                height={180}
                borderRadius={24}
                style={styles.heroSkeleton}
            />

            {/* Actions Row Skeleton */}
            <View style={styles.actionsRow}>
                {[1, 2, 3, 4].map(i => (
                    <View key={i} style={styles.actionItem}>
                        <Skeleton width={60} height={60} borderRadius={20} />
                        <Skeleton width={40} height={12} style={{ marginTop: 8 }} />
                    </View>
                ))}
            </View>

            {/* Section Header Skeleton */}
            <View style={styles.sectionHeader}>
                <Skeleton width={120} height={20} />
                <Skeleton width={50} height={16} />
            </View>

            {/* Transaction List Skeleton */}
            {[1, 2, 3].map(i => (
                <View key={i} style={styles.transactionCard}>
                    <Skeleton width={48} height={48} borderRadius={14} />
                    <View style={styles.transactionDetails}>
                        <Skeleton width="60%" height={16} />
                        <Skeleton width="40%" height={12} style={{ marginTop: 6 }} />
                    </View>
                    <View style={styles.transactionAmounts}>
                        <Skeleton width={60} height={16} />
                        <Skeleton width={40} height={12} style={{ marginTop: 6 }} />
                    </View>
                </View>
            ))}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    heroSkeleton: {
        marginBottom: SPACING.xl,
    },
    actionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: SPACING.xl,
    },
    actionItem: {
        alignItems: 'center',
        width: (width - SPACING.lg * 2) / 4 - 8,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    transactionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
    },
    transactionDetails: {
        flex: 1,
        marginLeft: 16,
    },
    transactionAmounts: {
        alignItems: 'flex-end',
    },
});

export default DashboardSkeleton;
