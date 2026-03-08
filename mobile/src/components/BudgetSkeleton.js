import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Skeleton from './Skeleton';
import { SPACING } from '../theme/theme';

const { width } = Dimensions.get('window');

const BudgetSkeleton = () => {
    return (
        <View style={styles.container}>
            {/* Summary Card Skeleton */}
            <Skeleton
                width="100%"
                height={180}
                borderRadius={24}
                style={styles.cardSkeleton}
            />

            {/* Section Header Skeleton */}
            <View style={styles.sectionHeader}>
                <Skeleton width={120} height={24} />
                <Skeleton width={60} height={20} />
            </View>

            {/* Category Cards Skeleton */}
            {[1, 2, 3, 4].map(i => (
                <View key={i} style={styles.catCardSkeleton}>
                    <Skeleton width={44} height={44} borderRadius={12} />
                    <View style={styles.catDetails}>
                        <Skeleton width="60%" height={18} />
                        <Skeleton width="40%" height={12} style={{ marginTop: 6 }} />
                    </View>
                    <View style={styles.catRight}>
                        <Skeleton width={50} height={18} />
                        <Skeleton width={30} height={12} style={{ marginTop: 6 }} />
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
    cardSkeleton: {
        marginBottom: 32,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    catCardSkeleton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    catDetails: {
        flex: 1,
        marginLeft: 14,
    },
    catRight: {
        alignItems: 'flex-end',
    },
});

export default BudgetSkeleton;
