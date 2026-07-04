// src/screens/TransactionDetailScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator, Dimensions, ScrollView, Modal, Animated, DeviceEventEmitter } from 'react-native';
import { MaterialIcons, Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const CATEGORY_THEMES = {
    'housing': { icon: 'home-outline', colors: ['#3B82F6', '#2563EB'], bg: '#E0F2FE', text: '#3B82F6' },
    'housing/rent': { icon: 'home-city-outline', colors: ['#3B82F6', '#2563EB'], bg: '#E0F2FE', text: '#3B82F6' },
    'home': { icon: 'home-outline', colors: ['#3B82F6', '#2563EB'], bg: '#E0F2FE', text: '#3B82F6' },
    'food & dining': { icon: 'food-fork-drink', colors: ['#F59E0B', '#D97706'], bg: '#FEF3C7', text: '#D97706' },
    'groceries': { icon: 'cart-outline', colors: ['#10B981', '#059669'], bg: '#D1FAE5', text: '#059669' },
    'transportation': { icon: 'car-outline', colors: ['#8B5CF6', '#7C3AED'], bg: '#EDE9FE', text: '#7C3AED' },
    'fuel': { icon: 'gas-station', colors: ['#F43F5E', '#E11D48'], bg: '#FFE4E6', text: '#E11D48' },
    'travel': { icon: 'airplane', colors: ['#F97316', '#EA580C'], bg: '#FFEDD5', text: '#EA580C' },
    'utilities': { icon: 'lightning-bolt-outline', colors: ['#0284C7', '#0369A1'], bg: '#E0F2FE', text: '#0369A1' },
    'bills & utilities': { icon: 'receipt', colors: ['#0284C7', '#0369A1'], bg: '#E0F2FE', text: '#0369A1' },
    'entertainment': { icon: 'movie-outline', colors: ['#EC4899', '#DB2777'], bg: '#FCE7F3', text: '#DB2777' },
    'shopping': { icon: 'shopping-outline', colors: ['#14B8A6', '#0D9488'], bg: '#CCFBF1', text: '#0D9488' },
    'health': { icon: 'hospital-box-outline', colors: ['#10B981', '#059669'], bg: '#D1FAE5', text: '#059669' },
    'healthcare': { icon: 'hospital-box-outline', colors: ['#10B981', '#059669'], bg: '#D1FAE5', text: '#059669' },
    'education': { icon: 'school-outline', colors: ['#EAB308', '#CA8A04'], bg: '#FEF9C3', text: '#CA8A04' },
    'income': { icon: 'cash-multiple', colors: ['#22C55E', '#16A34A'], bg: '#E6F8F0', text: '#16A34A' },
    'default': { icon: 'dots-horizontal', colors: ['#6B7280', '#4B5563'], bg: '#F3F4F6', text: '#4B5563' }
};

const getCategoryTheme = (catName) => {
    const key = (catName || '').toLowerCase();
    for (const [k, v] of Object.entries(CATEGORY_THEMES)) {
        if (key.includes(k) || k.includes(key)) return v;
    }
    return CATEGORY_THEMES.default;
};

const COLORS = {
    primary: '#2ABB8C',
    primaryLight: '#E6F8F0',
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; },
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
};

const TransactionDetailScreen = ({ route, navigation }) => {
    const styles = getStyles();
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
    const theme = getCategoryTheme(transaction.category_name || transaction.category);

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-IN', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    };

    const formatTime = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleTimeString('en-IN', {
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
                    <Ionicons name="arrow-back" size={22} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Audit Trail</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Premium Digital Receipt Card */}
                <View style={styles.receiptContainer}>
                    <View style={styles.receiptCard}>
                        {/* Interactive Category Colored Header Panel */}
                        <LinearGradient
                            colors={theme.colors}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.gradientHeaderPanel}
                        >
                            <View style={styles.iconContainerSquircle}>
                                <MaterialCommunityIcons name={theme.icon} size={28} color="#FFFFFF" />
                            </View>
                            <Text style={styles.receiptCategoryText}>
                                {transaction.category_name || transaction.category || 'Other'}
                            </Text>
                            <Text style={styles.receiptHeadingTitle} numberOfLines={1}>
                                {transaction.title || transaction.description || 'Transaction Log'}
                            </Text>
                        </LinearGradient>

                        {/* Amount & Status Panel */}
                        <View style={styles.amountPanel}>
                            <Text style={styles.amountLabel}>TRANSACTION AMOUNT</Text>
                            <Text style={[styles.amountValue, { color: isExpense ? COLORS.text : '#10B981' }]}>
                                {isExpense ? '-' : '+'}₹{absAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </Text>
                            <View style={[styles.pillBadge, { backgroundColor: isExpense ? '#FFF1F2' : '#E6F8F0' }]}>
                                <View style={[styles.statusDot, { backgroundColor: isExpense ? '#F43F5E' : '#10B981' }]} />
                                <Text style={[styles.statusTextPill, { color: isExpense ? '#F43F5E' : '#10B981' }]}>
                                    {isExpense ? 'Outflow Spent' : 'Inflow Deposited'}
                                </Text>
                            </View>
                        </View>

                        {/* Bento Grid details */}
                        <View style={styles.bentoDetailsGrid}>
                            <View style={styles.bentoDetailBox}>
                                <Text style={styles.detailBoxLabel}>DATE RECORDED</Text>
                                <Text style={styles.detailBoxValue}>{formatDate(transaction.date)}</Text>
                                <Text style={styles.detailBoxSub}>{formatTime(transaction.date)}</Text>
                            </View>

                            <View style={styles.bentoDetailBox}>
                                <Text style={styles.detailBoxLabel}>PAYMENT METHOD</Text>
                                <Text style={styles.detailBoxValue}>{transaction.account || 'Primary Wallet'}</Text>
                                <Text style={styles.detailBoxSub}>Digital Ledger Account</Text>
                            </View>

                            {transaction.notes ? (
                                <View style={styles.bentoDetailNotesBox}>
                                    <View style={styles.notesHeader}>
                                        <Feather name="edit-3" size={14} color="#64748B" />
                                        <Text style={styles.detailBoxLabel}>AUDITOR NOTES & MEMO</Text>
                                    </View>
                                    <Text style={styles.notesText}>{transaction.notes}</Text>
                                </View>
                            ) : null}
                        </View>
                    </View>
                </View>

                {/* Actions Panel */}
                <View style={styles.actionRow}>
                    <TouchableOpacity
                        style={styles.editButton}
                        onPress={() => navigation.navigate('AddTransaction', { transaction })}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={['#2ABB8C', '#23A67B']}
                            style={styles.gradientButton}
                        >
                            <Feather name="edit-2" size={18} color="#FFFFFF" />
                            <Text style={styles.buttonText}>Edit Transaction</Text>
                        </LinearGradient>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.deleteButtonIcon}
                        onPress={handleDelete}
                        disabled={deleting}
                        activeOpacity={0.8}
                    >
                        {deleting ? (
                            <ActivityIndicator size="small" color="#F43F5E" />
                        ) : (
                            <Feather name="trash-2" size={20} color="#F43F5E" />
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
                            <Feather name="alert-triangle" size={32} color="#F43F5E" />
                        </View>

                        <Text style={styles.modalTitle}>Delete Record?</Text>
                        <Text style={styles.modalMessage}>
                            Are you absolutely sure you want to delete this transaction audit entry? This action cannot be reversed.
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

const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 16,
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: COLORS.text,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    receiptContainer: {
        marginBottom: 24,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.05,
        shadowRadius: 20,
        elevation: 4,
    },
    receiptCard: {
        backgroundColor: COLORS.card,
        borderRadius: 28,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    gradientHeaderPanel: {
        padding: 24,
        alignItems: 'center',
    },
    iconContainerSquircle: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    receiptCategoryText: {
        fontSize: 10,
        fontWeight: '800',
        color: 'rgba(255, 255, 255, 0.8)',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    receiptHeadingTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    amountPanel: {
        alignItems: 'center',
        paddingVertical: 24,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        backgroundColor: COLORS.card,
    },
    amountLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: COLORS.textMuted,
        letterSpacing: 0.5,
        marginBottom: 6,
    },
    amountValue: {
        fontSize: 32,
        fontWeight: '900',
        letterSpacing: -0.5,
        marginBottom: 10,
    },
    pillBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 12,
        gap: 6,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    statusTextPill: {
        fontSize: 11,
        fontWeight: '800',
    },
    bentoDetailsGrid: {
        padding: 20,
        backgroundColor: COLORS.background,
        gap: 12,
    },
    bentoDetailBox: {
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    detailBoxLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: COLORS.textMuted,
        letterSpacing: 0.5,
        marginBottom: 6,
    },
    detailBoxValue: {
        fontSize: 14,
        fontWeight: '800',
        color: COLORS.text,
        marginBottom: 2,
    },
    detailBoxSub: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    bentoDetailNotesBox: {
        backgroundColor: global.isDarkMode ? 'rgba(217,119,6,0.1)' : '#FFFBEB',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: global.isDarkMode ? 'rgba(217,119,6,0.2)' : '#FEF3C7',
    },
    notesHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 6,
    },
    notesText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#D97706',
        lineHeight: 18,
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 8,
    },
    editButton: {
        flex: 1,
        height: 54,
        borderRadius: 18,
        overflow: 'hidden',
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 3,
    },
    gradientButton: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '800',
    },
    deleteButtonIcon: {
        width: 54,
        height: 54,
        borderRadius: 18,
        backgroundColor: global.isDarkMode ? 'rgba(244,63,94,0.15)' : '#FFF1F2',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: global.isDarkMode ? 'rgba(244,63,94,0.25)' : '#FFE4E6',
        shadowColor: '#F43F5E',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 1,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorText: {
        fontSize: 15,
        color: COLORS.textMuted,
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: width * 0.85,
        backgroundColor: COLORS.card,
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 6,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    modalIconContainer: {
        width: 60,
        height: 60,
        borderRadius: 20,
        backgroundColor: global.isDarkMode ? 'rgba(244,63,94,0.15)' : '#FFF1F2',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: COLORS.text,
        marginBottom: 8,
    },
    modalMessage: {
        fontSize: 13,
        color: COLORS.textMuted,
        textAlign: 'center',
        lineHeight: 18,
        marginBottom: 20,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 10,
        width: '100%',
    },
    modalCancelButton: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: COLORS.border,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCancelText: {
        color: COLORS.textMuted,
        fontWeight: '800',
        fontSize: 14,
    },
    modalDeleteButton: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: '#F43F5E',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalDeleteText: {
        color: '#FFFFFF',
        fontWeight: '800',
        fontSize: 14,
    }
});

export default TransactionDetailScreen;
