// src/screens/TransactionDetailScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator, Dimensions, ScrollView, Modal, Animated, DeviceEventEmitter } from 'react-native';
import { MaterialIcons, Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const getCategoryStyles = (category) => {
    const cat = category?.toLowerCase() || '';

    // Income (Green)
    if (cat.includes('income') || cat.includes('salary')) {
        return { family: 'MaterialCommunityIcons', bg: '#F0FDF4', color: '#10B981', icon: 'bank-transfer-in' };
    }

    // Food (Orange)
    if (cat.includes('food') || cat.includes('din') || cat.includes('restaur')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFF7ED', color: '#F97316', icon: 'silverware-fork-knife' };
    }

    // Groceries (Amber)
    if (cat.includes('grocer')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFFBEB', color: '#F59E0B', icon: 'cart-outline' };
    }

    // Housing (Indigo/Blue)
    if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
        return { family: 'MaterialCommunityIcons', bg: '#EEF2FF', color: '#4F46E5', icon: 'home-variant-outline' };
    }

    // Transportation (Red)
    if (cat.includes('transport') || cat.includes('car') || cat.includes('taxi')) {
        return { family: 'MaterialCommunityIcons', bg: '#FEF2F2', color: '#EF4444', icon: 'car-side' };
    }

    // Fuel (Orange/Red)
    if (cat.includes('fuel') || cat.includes('gas')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFF7ED', color: '#F97316', icon: 'gas-station' };
    }

    // Shopping (Rose/Pink)
    if (cat.includes('shop') || cat.includes('cloth')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFF1F2', color: '#E11D48', icon: 'shopping-outline' };
    }

    // Utilities & Bills (Blue)
    if (cat.includes('bill') || cat.includes('utilit') || cat.includes('phone')) {
        return { family: 'MaterialCommunityIcons', bg: '#EFF6FF', color: '#2563EB', icon: 'receipt' };
    }

    // Entertainment (Cyan/Teal)
    if (cat.includes('entertain') || cat.includes('mov') || cat.includes('game')) {
        return { family: 'MaterialCommunityIcons', bg: '#F0FDFA', color: '#0D9488', icon: 'gamepad-variant-outline' };
    }

    // Health (Rose/Pink)
    if (cat.includes('health') || cat.includes('med') || cat.includes('doctor')) {
        return { family: 'MaterialCommunityIcons', bg: '#FFF1F2', color: '#E11D48', icon: 'medical-bag' };
    }

    // Education (Purple)
    if (cat.includes('edu') || cat.includes('school')) {
        return { family: 'MaterialCommunityIcons', bg: '#F5F3FF', color: '#7C3AED', icon: 'school-outline' };
    }

    // Savings & Investment (Sky)
    if (cat.includes('save') || cat.includes('invest')) {
        return { family: 'MaterialCommunityIcons', bg: '#F0F9FF', color: '#0EA5E9', icon: 'piggy-bank-outline' };
    }

    return { family: 'MaterialCommunityIcons', bg: '#F9FAFB', color: '#6B7280', icon: 'tag-outline' };
};

const TransactionDetailScreen = ({ route, navigation }) => {
    const { transaction } = route.params || {};
    const { user } = useAuth();
    const [deleting, setDeleting] = useState(false);
    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const scaleAnim = React.useRef(new Animated.Value(0.9)).current;

    React.useEffect(() => {
        if (deleteModalVisible) {
            Animated.spring(scaleAnim, {
                toValue: 1,
                useNativeDriver: true,
                friction: 6,
            }).start();
        } else {
            scaleAnim.setValue(0.9);
        }
    }, [deleteModalVisible]);

    if (!transaction) {
        return (
            <View style={styles.centerContainer}>
                <Text style={styles.errorText}>Transaction not found</Text>
            </View>
        );
    }

    const isExpense = transaction.type === 'expense' || (transaction.amount < 0);
    const absAmount = Math.abs(transaction.amount || 0);
    const config = getCategoryStyles(transaction.category_name || transaction.category);

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const handleDeleteConfirm = async () => {
        setDeleting(true);
        try {
            const res = await api.delete(`/api/transactions/${transaction.id}`);
            if (res.data.success) {
                DeviceEventEmitter.emit('refresh_transactions');
                setDeleteModalVisible(false);
                navigation.goBack();
            }
        } catch (error) {
            Alert.alert("Error", "Could not delete transaction.");
            setDeleting(false);
        }
    };

    const handleDelete = () => {
        setDeleteModalVisible(true);
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons name="arrow-back" size={24} color="#1E232C" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Transaction Details</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Receipt Card */}
                <View style={styles.receiptContainer}>
                    <LinearGradient
                        colors={['#FFFFFF', '#F9FAFB']}
                        style={styles.receiptCard}
                    >
                        {/* Top Notch Effect */}
                        <View style={styles.receiptTopBorder} />

                        {/* Category Icon */}
                        <View style={[styles.iconContainer, { backgroundColor: config.bg }]}>
                            {config.family === 'MaterialCommunityIcons' ? (
                                <MaterialCommunityIcons name={config.icon} size={32} color={config.color} />
                            ) : config.family === 'Ionicons' ? (
                                <Ionicons name={config.icon} size={32} color={config.color} />
                            ) : (
                                <Feather name={config.icon} size={32} color={config.color} />
                            )}
                        </View>

                        <Text style={styles.categoryLabel}>
                            {transaction.category_name || transaction.category || 'Other'}
                        </Text>

                        <Text style={[styles.amount, { color: isExpense ? '#1E232C' : '#2ABB8C' }]}>
                            {isExpense ? '-' : '+'}₹{absAmount.toLocaleString('en-IN')}
                        </Text>

                        <Text style={styles.transactionTitle}>
                            {transaction.title || transaction.description || 'No Description'}
                        </Text>

                        {/* Dashed Line Separator */}
                        <View style={styles.dashedContainer}>
                            {[...Array(20)].map((_, i) => (
                                <View key={i} style={styles.dash} />
                            ))}
                        </View>

                        {/* Details Grid */}
                        <View style={styles.detailsGrid}>
                            <View style={styles.detailItem}>
                                <Text style={styles.detailLabel}>DATE & TIME</Text>
                                <Text style={styles.detailValue}>{formatDate(transaction.date)}</Text>
                            </View>

                            <View style={styles.detailItem}>
                                <Text style={styles.detailLabel}>PAYMENT METHOD</Text>
                                <Text style={styles.detailValue}>{transaction.account || 'Main Wallet'}</Text>
                            </View>

                            <View style={styles.detailItem}>
                                <Text style={styles.detailLabel}>STATUS</Text>
                                <View style={styles.statusRow}>
                                    <View style={styles.statusDot} />
                                    <Text style={styles.statusText}>Completed</Text>
                                </View>
                            </View>

                            {transaction.notes ? (
                                <View style={styles.detailItem}>
                                    <Text style={styles.detailLabel}>NOTES</Text>
                                    <Text style={styles.detailValue}>{transaction.notes}</Text>
                                </View>
                            ) : null}
                        </View>

                        {/* Bottom Receipt Edge */}
                        <View style={styles.receiptBottomBorder}>
                            {[...Array(15)].map((_, i) => (
                                <View key={i} style={styles.receiptZigZag} />
                            ))}
                        </View>
                    </LinearGradient>
                </View>

                {/* Actions */}
                <View style={styles.actionRow}>
                    <TouchableOpacity
                        style={styles.editButton}
                        onPress={() => navigation.navigate('AddTransaction', { transaction })}
                    >
                        <LinearGradient
                            colors={['#2ABB8C', '#23A67B']}
                            style={styles.gradientButton}
                        >
                            <Feather name="edit-2" size={18} color="#FFFFFF" />
                            <Text style={styles.buttonText}>Edit Details</Text>
                        </LinearGradient>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={handleDelete}
                        disabled={deleting}
                    >
                        {deleting ? (
                            <ActivityIndicator size="small" color="#FF3B30" />
                        ) : (
                            <>
                                <Feather name="trash-2" size={18} color="#FF3B30" />
                                <Text style={styles.deleteButtonText}>Delete</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>

            {/* Custom Delete Confirmation Modal */}
            <Modal
                visible={deleteModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setDeleteModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <Animated.View style={[styles.modalContent, { transform: [{ scale: scaleAnim }] }]}>
                        <View style={styles.modalIconContainer}>
                            <Feather name="alert-triangle" size={36} color="#FF3B30" />
                        </View>

                        <Text style={styles.modalTitle}>Delete Transaction?</Text>
                        <Text style={styles.modalMessage}>
                            Are you sure you want to delete this transaction? This action cannot be undone.
                        </Text>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelButton}
                                onPress={() => setDeleteModalVisible(false)}
                                disabled={deleting}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.modalDeleteButton}
                                onPress={handleDeleteConfirm}
                                disabled={deleting}
                            >
                                {deleting ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.modalDeleteText}>Delete</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </Animated.View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F5F6F8',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 35,
        paddingBottom: 15,
        backgroundColor: '#FFFFFF',
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#F7F8F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E232C',
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    receiptContainer: {
        marginBottom: 30,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10,
    },
    receiptCard: {
        borderRadius: 24,
        padding: 30,
        alignItems: 'center',
        overflow: 'hidden',
    },
    receiptTopBorder: {
        position: 'absolute',
        top: 0,
        width: 80,
        height: 4,
        backgroundColor: '#E6E8EB',
        borderBottomLeftRadius: 4,
        borderBottomRightRadius: 4,
    },
    iconContainer: {
        width: 80,
        height: 80,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 15,
    },
    categoryLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#8E8E93',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 10,
    },
    amount: {
        fontSize: 40,
        fontWeight: '900',
        letterSpacing: -1,
        marginBottom: 10,
    },
    transactionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E232C',
        textAlign: 'center',
        marginBottom: 25,
    },
    dashedContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
        marginBottom: 25,
    },
    dash: {
        width: 8,
        height: 2,
        backgroundColor: '#E6E8EB',
        marginHorizontal: 3,
    },
    detailsGrid: {
        width: '100%',
    },
    detailItem: {
        marginBottom: 20,
    },
    detailLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#8E8E93',
        letterSpacing: 0.5,
        marginBottom: 6,
    },
    detailValue: {
        fontSize: 15,
        fontWeight: '600',
        color: '#1E232C',
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#2ABB8C',
        marginRight: 8,
    },
    statusText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#2ABB8C',
    },
    receiptBottomBorder: {
        position: 'absolute',
        bottom: -5,
        flexDirection: 'row',
        width: '120%',
    },
    receiptZigZag: {
        width: 25,
        height: 25,
        backgroundColor: '#F5F6F8',
        transform: [{ rotate: '45deg' }],
        marginHorizontal: -5,
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 15,
    },
    editButton: {
        flex: 2,
        height: 56,
        borderRadius: 16,
        overflow: 'hidden',
    },
    gradientButton: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    deleteButton: {
        flex: 1,
        height: 56,
        borderRadius: 16,
        backgroundColor: '#FFF1F0',
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: '#FFE4E2',
    },
    deleteButtonText: {
        color: '#FF3B30',
        fontSize: 16,
        fontWeight: '700',
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorText: {
        fontSize: 16,
        color: '#8E8E93',
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: width * 0.85,
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        elevation: 10,
    },
    modalIconContainer: {
        width: 70,
        height: 70,
        borderRadius: 35,
        backgroundColor: '#FFF1F0',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#1E232C',
        marginBottom: 8,
    },
    modalMessage: {
        fontSize: 14,
        color: '#8E8E93',
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 24,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
    },
    modalCancelButton: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#F5F6F8',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCancelText: {
        color: '#8E8E93',
        fontWeight: '600',
        fontSize: 16,
    },
    modalDeleteButton: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#FF3B30',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalDeleteText: {
        color: '#FFFFFF',
        fontWeight: '600',
        fontSize: 16,
    }
});

export default TransactionDetailScreen;
