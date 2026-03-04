import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Skeleton from './Skeleton';
import { SPACING } from '../theme/theme';

const { width } = Dimensions.get('window');

const HistorySkeleton = () => {
    return (
        <View style={styles.container}>
            {[1, 2, 3, 4, 5, 6].map(i => (
                <View key={i} style={styles.card}>
                    <Skeleton width={48} height={48} borderRadius={16} />
                    <View style={styles.details}>
                        <Skeleton width="60%" height={16} />
                        <Skeleton width="40%" height={12} style={{ marginTop: 8 }} />
                    </View>
                    <View style={styles.amountBox}>
                        <Skeleton width={80} height={16} />
                    </View>
                </View>
            ))}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        padding: 20,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
    },
    details: {
        flex: 1,
        marginLeft: 16,
    },
    amountBox: {
        alignItems: 'flex-end',
    },
});

export default HistorySkeleton;
