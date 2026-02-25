import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl, Modal, TextInput, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/api';

const RecurringScreen = ({ navigation }) => {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [totalActive, setTotalActive] = useState(0);

    // Modal State
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [saving, setSaving] = useState(false);

    // Form State
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState('');
    const [frequency, setFrequency] = useState('monthly');
    const [isExpense, setIsExpense] = useState(true);

    // Simple Next Date (defaults to 1st of next month for basic UX)
    const getNextMonthFirstDay = () => {
        const d = new Date();
        d.setMonth(d.getMonth() + 1);
        d.setDate(1);
        return d.toISOString().split('T')[0];
    };
    const [nextDate, setNextDate] = useState(getNextMonthFirstDay());

    const fetchRecurring = useCallback(async () => {
        try {
            const res = await api.get('/api/recurring');
            if (res.data.success && res.data.data) {
                const activeItems = res.data.data.filter(r => r.is_active);
                setItems(activeItems);

                // Calculate total monthly commitment roughly
                const total = activeItems.reduce((acc, curr) => {
                    let monthlyAmount = Math.abs(curr.amount);
                    if (curr.frequency === 'yearly') monthlyAmount = monthlyAmount / 12;
                    if (curr.frequency === 'weekly') monthlyAmount = monthlyAmount * 4;
                    return acc + monthlyAmount;
                }, 0);
                setTotalActive(total);
            }
        } catch (err) {
            console.log('[Recurring Fetch Error]:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchRecurring();
    }, [fetchRecurring]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchRecurring();
    };

    const handleCreateSubscription = async () => {
        const amtNum = parseFloat(amount);

        if (!description || description.trim().length === 0) {
            Alert.alert("Missing Description", "Please enter a provider or description.");
            return;
        }

        if (isNaN(amtNum) || amtNum <= 0) {
            Alert.alert("Invalid Amount", "Please enter a valid positive amount.");
            return;
        }

        if (!category || category.trim().length === 0) {
            Alert.alert("Missing Category", "Please specify a category.");
            return;
        }

        try {
            setSaving(true);
            const amtNum = parseFloat(amount);
            const finalAmount = isExpense ? -Math.abs(amtNum) : Math.abs(amtNum);

            const payload = {
                description,
                amount: finalAmount,
                category,
                frequency,
                next_date: nextDate,
                account: 'Checking' // Default account for simplicity
            };

            const res = await api.post('/api/recurring', payload);
            if (res.data.success) {
                setShowCreateModal(false);
                setDescription('');
                setAmount('');
                setCategory('');
                await fetchRecurring();
            } else {
                Alert.alert("Error", res.data.message || "Failed to create subscription.");
            }
        } catch (error) {
            console.log("[Recurring Create Error]", error);
            Alert.alert("Error", "Could not connect to the server.");
        } finally {
            setSaving(false);
        }
    };

    const formatDate = (d) => {
        if (!d) return '';
        const date = new Date(d);
        return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    };

    const getFrequencyIcon = (freq) => {
        switch (freq) {
            case 'monthly': return 'calendar-today';
            case 'yearly': return 'calendar-month';
            case 'weekly': return 'view-week';
            default: return 'autorenew';
        }
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading Subscriptions...</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            >
                {/* Premium Hero Section */}
                <View style={styles.heroSection}>
                    <View style={styles.proBadgeContainer}>
                        <MaterialIcons name="workspace-premium" size={14} color="#D4AF37" />
                        <Text style={styles.proBadgeText}>PRO</Text>
                    </View>
                    <View style={styles.heroIconWrapper}>
                        <MaterialIcons name="autorenew" size={40} color="#D4AF37" />
                    </View>
                    <Text style={styles.heroTitle}>Active Subscriptions</Text>
                    <Text style={styles.heroSubtitle}>Your automated recurring payments</Text>

                    <View style={styles.heroFooter}>
                        <View style={styles.heroStats}>
                            <Text style={styles.heroStatsLabel}>Monthly Commitment</Text>
                            <Text style={styles.heroStatsValue}>₹{totalActive.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text>
                        </View>
                    </View>
                </View>

                {/* Subscriptions List */}
                <View style={styles.listContainer}>
                    <View style={styles.listHeaderRow}>
                        <View>
                            <Text style={styles.sectionTitle}>Your Plans</Text>
                            <Text style={styles.subtitleHint}>Tap to manage</Text>
                        </View>

                        <TouchableOpacity
                            style={styles.createBtn}
                            onPress={() => setShowCreateModal(true)}
                        >
                            <MaterialIcons name="add" size={18} color="white" />
                            <Text style={styles.createBtnText}>Add New</Text>
                        </TouchableOpacity>
                    </View>

                    {items.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="event-busy" size={64} color={COLORS.border} style={{ marginBottom: 16 }} />
                            <Text style={styles.emptyTitle}>No Active Subscriptions</Text>
                            <Text style={styles.emptyText}>You haven't set up any recurring payments yet.</Text>
                        </View>
                    ) : (
                        items.map((item) => (
                            <View key={item.id} style={styles.subCard}>
                                <View style={styles.subLeft}>
                                    <View style={[styles.iconContainer, { backgroundColor: item.amount < 0 ? '#FFF0ED' : '#F0F9F4' }]}>
                                        <MaterialIcons
                                            name={getFrequencyIcon(item.frequency)}
                                            size={24}
                                            color={item.amount < 0 ? COLORS.danger : COLORS.success}
                                        />
                                    </View>
                                    <View style={styles.subInfo}>
                                        <Text style={styles.subName} numberOfLines={1}>{String(item.description)}</Text>
                                        <Text style={styles.subCategory}>{String(item.category)} • {String(item.frequency).charAt(0).toUpperCase() + String(item.frequency).slice(1)}</Text>
                                    </View>
                                </View>
                                <View style={styles.subRight}>
                                    <Text style={[styles.subAmount, { color: item.amount < 0 ? COLORS.danger : COLORS.success }]}>
                                        {item.amount < 0 ? '-' : '+'}₹{Math.abs(item.amount).toLocaleString()}
                                    </Text>
                                    <Text style={styles.subNextDate}>Next: {formatDate(item.next_date)}</Text>
                                </View>
                            </View>
                        ))
                    )}
                </View>

                <View style={styles.infoBox}>
                    <MaterialIcons name="info-outline" size={20} color={COLORS.primary} style={{ marginRight: 8 }} />
                    <Text style={styles.infoText}>These transactions are automatically added to your ledger on their due dates.</Text>
                </View>

            </ScrollView>

            {/* Create Subscription Modal */}
            <Modal visible={showCreateModal} animationType="slide" transparent={true}>
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalContent, { marginTop: 'auto', marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, width: '100%', maxHeight: '90%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>New Subscription</Text>
                            <TouchableOpacity onPress={() => setShowCreateModal(false)} disabled={saving}>
                                <MaterialIcons name="close" size={24} color={COLORS.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ marginBottom: SPACING.md }}>

                            <View style={styles.typeToggleContainer}>
                                <TouchableOpacity
                                    style={[styles.typeToggleBtn, isExpense && styles.typeToggleActive]}
                                    onPress={() => setIsExpense(true)}
                                >
                                    <Text style={[styles.typeToggleText, isExpense && styles.typeToggleTextActive]}>Expense</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.typeToggleBtn, !isExpense && styles.typeToggleActiveIncome]}
                                    onPress={() => setIsExpense(false)}
                                >
                                    <Text style={[styles.typeToggleText, !isExpense && styles.typeToggleTextActiveIncome]}>Income</Text>
                                </TouchableOpacity>
                            </View>

                            <Text style={styles.inputLabel}>Provider / Description</Text>
                            <TextInput
                                style={styles.textInputFull}
                                value={description}
                                onChangeText={setDescription}
                                placeholder="E.g., Netflix, Salary, Gym"
                                placeholderTextColor={COLORS.textMuted}
                            />

                            <Text style={styles.inputLabel}>Amount</Text>
                            <View style={[styles.inputContainer, { marginBottom: SPACING.lg }]}>
                                <Text style={styles.currencySymbol}>₹</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={amount}
                                    onChangeText={setAmount}
                                    keyboardType="numeric"
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textMuted}
                                />
                            </View>

                            <Text style={styles.inputLabel}>Category</Text>
                            <TextInput
                                style={styles.textInputFull}
                                value={category}
                                onChangeText={setCategory}
                                placeholder="E.g., Entertainment, Housing"
                                placeholderTextColor={COLORS.textMuted}
                            />

                            <Text style={styles.inputLabel}>Frequency</Text>
                            <View style={styles.frequencyRow}>
                                {['weekly', 'monthly', 'yearly'].map((f) => (
                                    <TouchableOpacity
                                        key={f}
                                        style={[styles.freqChip, frequency === f && styles.freqChipActive]}
                                        onPress={() => setFrequency(f)}
                                    >
                                        <Text style={[styles.freqChipText, frequency === f && styles.freqChipTextActive]}>
                                            {f.charAt(0).toUpperCase() + f.slice(1)}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <TouchableOpacity
                                style={[
                                    styles.saveButton,
                                    (saving || !description || !amount || !category) && { opacity: 0.5 },
                                    { marginTop: SPACING.xl }
                                ]}
                                onPress={handleCreateSubscription}
                                disabled={saving || !description || !amount || !category}
                            >
                                {saving ? (
                                    <ActivityIndicator color="white" size="small" />
                                ) : (
                                    <Text style={styles.saveButtonText}>Add Subscription</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.background,
    },
    loadingText: {
        marginTop: SPACING.md,
        color: COLORS.primary,
        fontWeight: 'bold',
        letterSpacing: 1,
    },
    scrollContent: {
        paddingBottom: SPACING.xxl * 2,
    },
    // Hero Styles
    heroSection: {
        alignItems: 'center',
        paddingVertical: SPACING.xxl,
        backgroundColor: '#1A362B', // Premium dark green
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        elevation: 15,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 15 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        marginBottom: SPACING.xl,
        position: 'relative',
    },
    proBadgeContainer: {
        position: 'absolute',
        top: SPACING.xl,
        right: SPACING.lg,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 175, 55, 0.15)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    proBadgeText: {
        color: '#D4AF37',
        fontSize: 10,
        fontWeight: '900',
        marginLeft: 4,
        letterSpacing: 1,
    },
    heroIconWrapper: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(212, 175, 55, 0.15)', // Gold tint
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.lg,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    heroTitle: {
        fontSize: 26,
        fontWeight: '800',
        color: 'white',
        letterSpacing: 0.5,
    },
    heroSubtitle: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.7)',
        marginTop: 4,
        fontWeight: '500',
        marginBottom: SPACING.xl,
    },
    heroFooter: {
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.1)',
        paddingHorizontal: SPACING.xl,
        paddingVertical: SPACING.md,
        borderRadius: 20,
    },
    heroStatsLabel: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 12,
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 4,
    },
    heroStatsValue: {
        color: '#D4AF37',
        fontSize: 24,
        fontWeight: 'bold',
    },
    heroStats: {
        alignItems: 'center',
    },
    // List Styles
    listContainer: {
        paddingHorizontal: SPACING.md,
    },
    listHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginBottom: SPACING.md,
        paddingHorizontal: SPACING.xs,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    subtitleHint: {
        fontSize: 12,
        color: COLORS.primary,
        fontWeight: '500',
        marginBottom: 2,
    },
    createBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: BORDER_RADIUS.md,
    },
    createBtnText: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 12,
        marginLeft: 4,
    },
    subCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        backgroundColor: COLORS.card,
        borderRadius: 24,
        marginBottom: 12,
        elevation: 6,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.02)',
    },
    subLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 8,
    },
    iconContainer: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    subInfo: {
        flex: 1,
    },
    subName: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
        letterSpacing: -0.3,
        marginBottom: 4,
    },
    subCategory: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    subRight: {
        alignItems: 'flex-end',
    },
    subAmount: {
        fontSize: 17,
        fontWeight: '800',
        letterSpacing: -0.5,
        marginBottom: 4,
    },
    subNextDate: {
        fontSize: 11,
        color: COLORS.primary,
        fontWeight: '600',
    },
    // Empty & Info
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: SPACING.xxl,
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 8,
    },
    emptyText: {
        color: COLORS.textMuted,
        fontSize: 14,
        textAlign: 'center',
    },
    infoBox: {
        marginHorizontal: SPACING.md,
        marginTop: SPACING.xl,
        padding: SPACING.md,
        backgroundColor: 'rgba(78, 122, 94, 0.05)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(78, 122, 94, 0.1)',
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    infoText: {
        flex: 1,
        color: COLORS.primary,
        fontSize: 13,
        fontWeight: '500',
        lineHeight: 20,
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: SPACING.xl,
        width: '90%',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.lg,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.text,
        marginBottom: SPACING.sm,
        marginTop: SPACING.md,
    },
    textInputFull: {
        borderWidth: 1.5,
        borderColor: COLORS.border,
        borderRadius: BORDER_RADIUS.md,
        paddingHorizontal: SPACING.md,
        paddingVertical: 14,
        backgroundColor: '#FAFAFA',
        fontSize: 16,
        color: COLORS.text,
        marginBottom: SPACING.sm,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: COLORS.border,
        borderRadius: BORDER_RADIUS.md,
        paddingHorizontal: SPACING.md,
        backgroundColor: '#FAFAFA',
    },
    currencySymbol: {
        fontSize: 24,
        fontWeight: 'bold',
        color: COLORS.text,
        marginRight: SPACING.sm,
    },
    amountInput: {
        flex: 1,
        fontSize: 24,
        fontWeight: 'bold',
        color: COLORS.text,
        paddingVertical: SPACING.md,
    },
    saveButton: {
        backgroundColor: COLORS.primary,
        borderRadius: BORDER_RADIUS.md,
        paddingVertical: 14,
        alignItems: 'center',
    },
    saveButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    typeToggleContainer: {
        flexDirection: 'row',
        backgroundColor: '#F0EFEB',
        borderRadius: BORDER_RADIUS.md,
        marginBottom: SPACING.md,
        padding: 4,
    },
    typeToggleBtn: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: BORDER_RADIUS.md - 4,
    },
    typeToggleActive: {
        backgroundColor: 'white',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
    },
    typeToggleActiveIncome: {
        backgroundColor: COLORS.success,
        elevation: 2,
    },
    typeToggleText: {
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    typeToggleTextActive: {
        color: COLORS.danger,
    },
    typeToggleTextActiveIncome: {
        color: 'white',
    },
    frequencyRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: SPACING.sm,
    },
    freqChip: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 10,
        backgroundColor: '#F0EFEB',
        marginHorizontal: 4,
    },
    freqChipActive: {
        backgroundColor: 'rgba(212, 175, 55, 0.15)',
        borderWidth: 1,
        borderColor: '#D4AF37',
    },
    freqChipText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    freqChipTextActive: {
        color: '#D4AF37',
        fontWeight: 'bold',
    }
});

export default RecurringScreen;
