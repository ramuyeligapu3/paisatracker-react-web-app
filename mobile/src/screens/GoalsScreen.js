import React, { useState, useEffect, useCallback } from 'react';
import {
    View, Text, StyleSheet, SafeAreaView, ScrollView,
    TouchableOpacity, ActivityIndicator, Modal, TextInput,
    KeyboardAvoidingView, Platform, Alert, RefreshControl
} from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/api';

const GoalsScreen = ({ navigation }) => {
    // Data State
    const [goals, setGoals] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Modal State
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showAddFundsModal, setShowAddFundsModal] = useState(false);
    const [selectedGoal, setSelectedGoal] = useState(null);
    const [saving, setSaving] = useState(false);

    // Form State (Create)
    const [name, setName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    const [currentAmount, setCurrentAmount] = useState('');

    // Simple Deadline (defaults to 1 year from now for basic UX)
    const getNextYearDate = () => {
        const d = new Date();
        d.setFullYear(d.getFullYear() + 1);
        return d.toISOString().split('T')[0];
    };
    const [deadline, setDeadline] = useState(getNextYearDate());

    // Form State (Add Funds)
    const [fundAmount, setFundAmount] = useState('');

    const fetchGoals = useCallback(async () => {
        try {
            const res = await api.get('/api/goals');
            if (res.data.success && res.data.data) {
                setGoals(res.data.data);
            } else {
                setGoals([]);
            }
        } catch (err) {
            console.log('[Goals Fetch Error]:', err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchGoals();
    }, [fetchGoals]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchGoals();
    };

    const handleCreateGoal = async () => {
        const target = parseFloat(targetAmount);
        const current = parseFloat(currentAmount) || 0;

        if (!name || name.trim().length === 0) {
            Alert.alert("Missing Name", "Please provide a name for your financial goal.");
            return;
        }

        if (isNaN(target) || target <= 0) {
            Alert.alert("Invalid Target", "Target amount must be a positive number.");
            return;
        }

        if (current < 0) {
            Alert.alert("Invalid Funding", "Initial funding cannot be negative.");
            return;
        }

        try {
            setSaving(true);
            const payload = {
                name,
                target_amount: parseFloat(targetAmount),
                current_amount: parseFloat(currentAmount) || 0,
                deadline: deadline
            };

            const res = await api.post('/api/goals', payload);
            if (res.data.success) {
                setShowCreateModal(false);
                setName('');
                setTargetAmount('');
                setCurrentAmount('');
                await fetchGoals();
            } else {
                Alert.alert("Error", res.data.message || "Failed to create goal.");
            }
        } catch (error) {
            console.log("[Goal Create Error]", error);
            Alert.alert("Error", "Could not connect to the server.");
        } finally {
            setSaving(false);
        }
    };

    const handleAddFunds = async () => {
        if (!selectedGoal) return;

        const amtToAdd = parseFloat(fundAmount);
        if (!fundAmount || isNaN(amtToAdd) || amtToAdd <= 0) {
            Alert.alert("Invalid Amount", "Please enter a positive amount to deposit.");
            return;
        }

        try {
            setSaving(true);

            const newTotal = (selectedGoal.current_amount || 0) + amtToAdd;
            const payload = { current_amount: newTotal };

            const res = await api.patch(`/api/goals/${selectedGoal.id}`, payload);
            if (res.data.success) {
                setShowAddFundsModal(false);
                setFundAmount('');
                setSelectedGoal(null);
                await fetchGoals();
            } else {
                Alert.alert("Error", res.data.message || "Failed to add funds.");
            }
        } catch (error) {
            console.log("[Goal Update Error]", error);
            Alert.alert("Error", "Could not connect to the server.");
        } finally {
            setSaving(false);
        }
    };

    const calculateOverallProgress = () => {
        if (goals.length === 0) return { saved: 0, target: 0, pct: 0 };
        const saved = goals.reduce((sum, g) => sum + (g.current_amount || 0), 0);
        const target = goals.reduce((sum, g) => sum + (g.target_amount || 0), 0);
        const pct = target > 0 ? (saved / target) * 100 : 0;
        return { saved, target, pct };
    };

    const { saved: totalSaved, target: totalTarget, pct: totalPct } = calculateOverallProgress();

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>

            {/* --- Modals --- */}
            {/* Create Goal Modal */}
            <Modal visible={showCreateModal} animationType="slide" transparent={true}>
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalContent, { marginTop: 'auto', marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, width: '100%', maxHeight: '90%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Create New Goal</Text>
                            <TouchableOpacity onPress={() => setShowCreateModal(false)} disabled={saving}>
                                <MaterialIcons name="close" size={24} color={COLORS.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ marginBottom: SPACING.md }}>
                            <Text style={styles.inputLabel}>Goal Name</Text>
                            <TextInput
                                style={styles.textInputFull}
                                value={name}
                                onChangeText={setName}
                                placeholder="E.g., New Car, Vacation"
                                placeholderTextColor={COLORS.textMuted}
                            />

                            <Text style={styles.inputLabel}>Target Amount</Text>
                            <View style={[styles.inputContainer, { marginBottom: SPACING.sm }]}>
                                <Text style={styles.currencySymbol}>₹</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={targetAmount}
                                    onChangeText={setTargetAmount}
                                    keyboardType="numeric"
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textMuted}
                                />
                            </View>

                            <Text style={styles.inputLabel}>Initial Funding (Optional)</Text>
                            <View style={[styles.inputContainer, { marginBottom: SPACING.lg }]}>
                                <Text style={styles.currencySymbol}>₹</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={currentAmount}
                                    onChangeText={setCurrentAmount}
                                    keyboardType="numeric"
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textMuted}
                                />
                            </View>

                            <TouchableOpacity
                                style={[
                                    styles.saveButton,
                                    (saving || !name || !targetAmount) && { opacity: 0.5 },
                                    { marginTop: SPACING.md }
                                ]}
                                onPress={handleCreateGoal}
                                disabled={saving || !name || !targetAmount}
                            >
                                {saving ? (
                                    <ActivityIndicator color="white" size="small" />
                                ) : (
                                    <Text style={styles.saveButtonText}>Create Goal</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Add Funds Modal */}
            <Modal visible={showAddFundsModal} animationType="fade" transparent={true}>
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.centerModalContent}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalTitle}>Add Funds</Text>
                                <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 2 }}>
                                    {selectedGoal?.name}
                                </Text>
                            </View>
                            <TouchableOpacity onPress={() => { setShowAddFundsModal(false); setSelectedGoal(null); setFundAmount(''); }} disabled={saving}>
                                <MaterialIcons name="close" size={24} color={COLORS.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.inputLabel}>Amount to Add</Text>
                        <View style={[styles.inputContainer, { marginBottom: SPACING.xl }]}>
                            <Text style={styles.currencySymbol}>₹</Text>
                            <TextInput
                                style={styles.amountInput}
                                value={fundAmount}
                                onChangeText={setFundAmount}
                                keyboardType="numeric"
                                placeholder="0.00"
                                placeholderTextColor={COLORS.textMuted}
                                autoFocus={true}
                                editable={!saving}
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.saveButton, (saving || !fundAmount) && { opacity: 0.7 }]}
                            onPress={handleAddFunds}
                            disabled={saving || !fundAmount}
                        >
                            {saving ? (
                                <ActivityIndicator color="white" size="small" />
                            ) : (
                                <Text style={styles.saveButtonText}>Deposit to Goal</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
            {/* --- End Modals --- */}

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            >

                {/* Hero Section */}
                <View style={styles.heroSection}>
                    <View style={styles.heroIconWrapper}>
                        <MaterialIcons name="flag" size={40} color="#D4AF37" />
                    </View>
                    <Text style={styles.heroTitle}>Financial Goals</Text>
                    <Text style={styles.heroSubtitle}>Build your future, one step at a time</Text>

                    {/* Overall Progress Block within Hero */}
                    <View style={styles.heroProgressBlock}>
                        <View style={styles.heroProgressHeader}>
                            <Text style={styles.heroProgressLabel}>Total Saved</Text>
                            <Text style={styles.heroProgressPct}>{totalPct.toFixed(1)}%</Text>
                        </View>

                        <View style={styles.heroTrack}>
                            <View
                                style={[
                                    styles.heroFill,
                                    {
                                        width: `${Math.min(totalPct, 100)}%`,
                                    }
                                ]}
                            />
                        </View>

                        <View style={styles.heroProgressFooter}>
                            <Text style={styles.heroFooterAmount}>₹{Math.round(totalSaved).toLocaleString()}</Text>
                            <Text style={styles.heroFooterAmount}>Target: ₹{Math.round(totalTarget).toLocaleString()}</Text>
                        </View>
                    </View>
                </View>

                {/* Goals List */}
                <View style={styles.listContainer}>
                    <View style={styles.listHeaderRow}>
                        <View>
                            <Text style={styles.sectionTitle}>Your Goals</Text>
                            <Text style={styles.subtitleHint}>Tap to add funds</Text>
                        </View>

                        <TouchableOpacity
                            style={styles.createBtn}
                            onPress={() => setShowCreateModal(true)}
                        >
                            <MaterialIcons name="add" size={18} color="white" />
                            <Text style={styles.createBtnText}>New Goal</Text>
                        </TouchableOpacity>
                    </View>

                    {goals.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="tour" size={48} color={COLORS.border} />
                            <Text style={styles.emptyText}>You haven't set any financial goals yet.</Text>
                        </View>
                    ) : (
                        goals.map((g, index) => {
                            const cur = g.current_amount || 0;
                            const tgt = g.target_amount || 0;
                            const pct = tgt > 0 ? (cur / tgt) * 100 : 0;
                            const isCompleted = pct >= 100;

                            return (
                                <TouchableOpacity
                                    key={g.id || `goal-${index}`}
                                    style={[styles.goalCard, isCompleted && styles.goalCardCompleted]}
                                    onPress={() => {
                                        if (!isCompleted) {
                                            setSelectedGoal(g);
                                            setShowAddFundsModal(true);
                                        } else {
                                            Alert.alert("Goal Completed", "You have already reached this goal!");
                                        }
                                    }}
                                >
                                    <View style={styles.goalHeader}>
                                        <View style={styles.goalTitleContainer}>
                                            <View style={[styles.goalIconBox, isCompleted && { backgroundColor: COLORS.success }]}>
                                                <MaterialIcons name={isCompleted ? "emoji-events" : "star"} size={20} color={isCompleted ? "white" : COLORS.primary} />
                                            </View>
                                            <Text style={styles.goalName}>{g.name}</Text>
                                        </View>
                                        <Text style={[styles.goalPct, isCompleted && { color: COLORS.success }]}>
                                            {pct.toFixed(0)}%
                                        </Text>
                                    </View>

                                    <View style={styles.goalTrack}>
                                        <View
                                            style={[
                                                styles.goalFill,
                                                { width: `${Math.min(pct, 100)}%` },
                                                isCompleted && { backgroundColor: COLORS.success }
                                            ]}
                                        />
                                    </View>

                                    <View style={styles.goalFooter}>
                                        <Text style={styles.goalFooterText}>
                                            ₹{Math.round(cur).toLocaleString()} / ₹{Math.round(tgt).toLocaleString()}
                                        </Text>
                                        {isCompleted ? (
                                            <Text style={[styles.goalFooterSubtext, { color: COLORS.success, fontWeight: 'bold' }]}>Completed!</Text>
                                        ) : (
                                            <Text style={styles.goalFooterSubtext}>
                                                ₹{Math.round(tgt - cur).toLocaleString()} remaining
                                            </Text>
                                        )}
                                    </View>
                                </TouchableOpacity>
                            );
                        })
                    )}
                </View>

            </ScrollView>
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
    scrollContent: {
        paddingBottom: SPACING.xxl * 2,
    },
    // Hero Styles
    heroSection: {
        alignItems: 'center',
        paddingVertical: 32,
        paddingHorizontal: SPACING.lg,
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
    heroIconWrapper: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(212, 175, 55, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.md,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    heroTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: 'white',
        marginBottom: 4,
    },
    heroSubtitle: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.7)',
        marginBottom: SPACING.xl,
    },
    // Hero Progress Block
    heroProgressBlock: {
        width: '100%',
        backgroundColor: 'rgba(255,255,255,0.08)',
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.lg,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    heroProgressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.sm,
    },
    heroProgressLabel: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 14,
        fontWeight: '500',
    },
    heroProgressPct: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
    },
    heroTrack: {
        width: '100%',
        height: 12,
        backgroundColor: 'rgba(0,0,0,0.3)',
        borderRadius: 6,
        overflow: 'hidden',
        marginBottom: SPACING.sm,
    },
    heroFill: {
        height: '100%',
        borderRadius: 6,
        backgroundColor: '#D4AF37'
    },
    heroProgressFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    heroFooterAmount: {
        color: 'rgba(255,255,255,0.6)',
        fontSize: 12,
    },
    // List Styles
    listContainer: {
        paddingHorizontal: SPACING.lg,
        marginTop: SPACING.md,
    },
    listHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginBottom: SPACING.lg,
    },
    sectionTitle: {
        fontSize: 20,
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
    goalCard: {
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.lg,
        marginBottom: SPACING.md,
        elevation: 4,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    goalCardCompleted: {
        borderColor: COLORS.success,
        backgroundColor: '#F7FCF8',
    },
    goalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    goalTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    goalIconBox: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: 'rgba(78, 122, 94, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.sm,
    },
    goalName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    goalPct: {
        fontSize: 16,
        fontWeight: '800',
        color: COLORS.primary,
    },
    goalTrack: {
        width: '100%',
        height: 10,
        backgroundColor: '#F0EFEB',
        borderRadius: 5,
        overflow: 'hidden',
        marginBottom: SPACING.sm,
    },
    goalFill: {
        height: '100%',
        borderRadius: 5,
        backgroundColor: COLORS.primary,
    },
    goalFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    goalFooterText: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.text,
    },
    goalFooterSubtext: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: SPACING.xxl,
    },
    emptyText: {
        marginTop: SPACING.md,
        color: COLORS.textMuted,
        fontSize: 14,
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
    centerModalContent: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: SPACING.xl,
        width: '85%',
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
});

export default GoalsScreen;
