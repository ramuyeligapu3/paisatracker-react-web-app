import React from 'react';
import { View, StyleSheet, ScrollView, Dimensions } from 'react-native';
import Skeleton from './Skeleton';
import { COLORS } from '../theme/theme'; // using existing colors if accessible, or hardcoded for skeleton

const { width } = Dimensions.get('window');

const ChartsSkeleton = () => {
    return (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Filter */}
            <View style={styles.filterContainer}>
                <Skeleton width="30%" height={32} borderRadius={8} />
                <Skeleton width="30%" height={32} borderRadius={8} />
                <Skeleton width="30%" height={32} borderRadius={8} />
            </View>

            {/* Net Savings Card */}
            <View style={styles.card}>
                <Skeleton width={120} height={16} style={{ marginBottom: 12 }} />
                <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 24 }]}>
                    <Skeleton width={160} height={40} />
                    <Skeleton width={140} height={24} borderRadius={12} />
                </View>

                <View style={styles.row}>
                    <View style={styles.splitBox}>
                        <Skeleton width={80} height={12} style={{ marginBottom: 8 }} />
                        <Skeleton width={100} height={20} style={{ marginBottom: 6 }} />
                        <Skeleton width={70} height={12} />
                    </View>
                    <View style={{ width: 12 }} />
                    <View style={styles.splitBox}>
                        <Skeleton width={80} height={12} style={{ marginBottom: 8 }} />
                        <Skeleton width={100} height={20} style={{ marginBottom: 6 }} />
                        <Skeleton width={70} height={12} />
                    </View>
                </View>
            </View>

            {/* Bar Chart Card */}
            <View style={styles.card}>
                <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 20 }]}>
                    <View>
                        <Skeleton width={80} height={12} style={{ marginBottom: 6 }} />
                        <Skeleton width={140} height={32} />
                    </View>
                    <Skeleton width={60} height={24} borderRadius={12} />
                </View>

                {/* Simulated Bars */}
                <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'flex-end', height: 150 }]}>
                    {[40, 70, 50, 100, 60, 30, 80].map((h, i) => (
                        <Skeleton key={`bar-${i}`} width={24} height={`${h}%`} borderRadius={8} />
                    ))}
                </View>
            </View>

            {/* Donut Card */}
            <View style={{ marginBottom: 24 }}>
                <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 16 }]}>
                    <Skeleton width={150} height={20} />
                    <Skeleton width={50} height={16} />
                </View>

                <View style={styles.card}>
                    <View style={styles.donutTopRow}>
                        <Skeleton width={130} height={130} borderRadius={65} />
                        <View style={{ flex: 1, paddingLeft: 20, justifyContent: 'center' }}>
                            {[1, 2, 3, 4].map(i => (
                                <View key={`leg-${i}`} style={[styles.row, { marginBottom: 12 }]}>
                                    <Skeleton width={12} height={12} borderRadius={6} style={{ marginRight: 8 }} />
                                    <Skeleton width={80} height={14} />
                                </View>
                            ))}
                        </View>
                    </View>

                    <View style={styles.divider} />

                    {/* Category List */}
                    {[1, 2, 3].map(i => (
                        <View key={`cat-${i}`} style={styles.categoryRow}>
                            <Skeleton width={40} height={40} borderRadius={12} style={{ marginRight: 12 }} />
                            <View style={{ flex: 1 }}>
                                <Skeleton width={100} height={16} style={{ marginBottom: 6 }} />
                                <Skeleton width={140} height={12} />
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                                <Skeleton width={70} height={16} style={{ marginBottom: 6 }} />
                                <Skeleton width={40} height={12} />
                            </View>
                        </View>
                    ))}
                </View>
            </View>

            {/* Highlights Card */}
            <View style={styles.card}>
                <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 20 }]}>
                    <Skeleton width={100} height={20} />
                    <Skeleton width={80} height={14} />
                </View>
                {[1, 2, 3].map(i => (
                    <View key={`high-${i}`}>
                        <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 }]}>
                            <View>
                                <Skeleton width={120} height={12} style={{ marginBottom: 8 }} />
                                <Skeleton width={160} height={16} />
                            </View>
                            <Skeleton width={80} height={24} borderRadius={12} />
                        </View>
                        {i < 3 && <View style={styles.dividerLight} />}
                    </View>
                ))}
            </View>

        </ScrollView>
    );
};

const styles = StyleSheet.create({
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 100,
        paddingTop: 0,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    filterContainer: {
        flexDirection: 'row',
        backgroundColor: '#F3F4F6',
        borderRadius: 12,
        padding: 4,
        marginBottom: 20,
        height: 40,
        justifyContent: 'space-between'
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 20,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.02,
        shadowRadius: 8,
        elevation: 1,
    },
    splitBox: {
        flex: 1,
        backgroundColor: '#F9FAFB',
        padding: 16,
        borderRadius: 12,
    },
    donutTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
    },
    divider: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginVertical: 16,
    },
    dividerLight: {
        height: 1,
        backgroundColor: 'rgba(243, 244, 246, 0.5)',
    },
    categoryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(243, 244, 246, 0.5)',
    }
});

export default ChartsSkeleton;
