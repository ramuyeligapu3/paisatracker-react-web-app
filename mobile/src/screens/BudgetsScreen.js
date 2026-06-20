import React, { useState, useEffect, useCallback } from 'react';
import {
    View, Text, StyleSheet, SafeAreaView, ScrollView,
    TouchableOpacity, ActivityIndicator, Dimensions, Modal, TextInput, KeyboardAvoidingView, Platform, Alert,
    DeviceEventEmitter
} from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import api from '../api/api';
import BudgetSkeleton from '../components/BudgetSkeleton';

const { width } = Dimensions.get('window');

const getCategoryStyles = (category) => {
    const cat = category?.toLowerCase() || '';
    if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant')) {
        return { bg: '#FEF3C7', fg: '#F59E0B', icon: 'food-fork-drink' };
    }
    if (cat.includes('grocer')) {
        return { bg: '#ECFCCB', fg: '#84CC16', icon: 'cart-outline' };
    }
    if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
        return { bg: '#DBEAFE', fg: '#3B82F6', icon: 'home-city-outline' };
    }
    if (cat.includes('transport') || cat.includes('car')) {
        return { bg: '#EDE9FE', fg: '#8B5CF6', icon: 'car-outline' };
    }
    if (cat.includes('fuel') || cat.includes('gas')) {
        return { bg: '#FFE4E6', fg: '#F43F5E', icon: 'gas-station' };
    }
    if (cat.includes('travel')) {
        return { bg: '#FFEDD5', fg: '#F97316', icon: 'airplane' };
    }
    if (cat.includes('utilit') || cat.includes('bill')) {
        return { bg: '#E0F2FE', fg: '#0284C7', icon: 'receipt' };
    }
    if (cat.includes('entertain') || cat.includes('movie')) {
        return { bg: '#FCE7F3', fg: '#EC4899', icon: 'movie-outline' };
    }
    if (cat.includes('shop')) {
        return { bg: '#CCFBF1', fg: '#14B8A6', icon: 'shopping-outline' };
    }
    if (cat.includes('health') || cat.includes('medical')) {
        return { bg: '#D1FAE5', fg: '#10B981', icon: 'hospital-box-outline' };
    }
    if (cat.includes('educat')) {
        return { bg: '#FEF9C3', fg: '#EAB308', icon: 'school-outline' };
    }
    if (cat.includes('salary') || cat.includes('income')) {
        return { bg: '#E0E7FF', fg: '#6366F1', icon: 'cash-multiple' };
    }
    if (cat.includes('invest')) {
        return { bg: '#F3E8FF', fg: '#A855F7', icon: 'chart-line' };
    }
    return { bg: '#F3F4F6', fg: '#6B7280', icon: 'dots-horizontal' };
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const BudgetsScreen = ({ route }) => {
    const { month, year } = route.params || {};
    const now = new Date();

    // Filters
    const [selectedMonth, setSelectedMonth] = useState(month || now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(year || now.getFullYear());
    const [showMonthPicker, setShowMonthPicker] = useState(false);

    // Data
    const [budgets, setBudgets] = useState([]);
    const [loading, setLoading] = useState(true);

    // Edit/Create Modal State
    const [selectedCategory, setSelectedCategory] = useState(null);
    const [editAmount, setEditAmount] = useState('');
    const [saving, setSaving] = useState(false);

    // Create Plan State
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newCategory, setNewCategory] = useState('');

    // Pre-defined categories for quick selection
    const ALL_CATEGORIES = ['Food & Dining', 'Transportation', 'Shopping', 'Entertainment', 'Housing', 'Utilities', 'Healthcare', 'Personal Care', 'Education', 'Miscellaneous'];

    const fetchBudgets = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.get('/api/budgets', {
                params: { month: selectedMonth, year: selectedYear }
            });
            if (res.data.success && res.data.data) {
                setBudgets(res.data.data);
            } else {
                setBudgets([]);
            }
        } catch (err) {
            console.log('[Budget Fetch Error]:', err.message);
            setBudgets([]);
        } finally {
            setLoading(false);
        }
    }, [selectedMonth, selectedYear]);

    useEffect(() => {
        fetchBudgets();

        // Listen for transaction updates (add, edit, delete) to dynamically reload budget spent values
        const subscription = DeviceEventEmitter.addListener('refresh_transactions', () => {
            fetchBudgets();
        });

        return () => {
            subscription.remove();
        };
    }, [fetchBudgets]);

    const handleSaveBudget = async () => {
        const amount = parseFloat(editAmount);
        const categoryName = selectedCategory ? selectedCategory.category : newCategory;

        if (!editAmount || isNaN(amount) || amount <= 0) {
            Alert.alert("Invalid Amount", "Please enter a valid positive budget amount.");
            return;
        }

        if (!categoryName || categoryName.trim().length === 0) {
            Alert.alert("Missing Category", "Please select or enter a category name.");
            return;
        }

        try {
            setSaving(true);
            const payload = {
                category: selectedCategory ? selectedCategory.category : newCategory,
                month: selectedMonth,
                year: selectedYear,
                amount: parseFloat(editAmount)
            };

            const res = await api.put('/api/budgets', payload);
            if (res.data.success) {
                // Refresh data
                await fetchBudgets();
                setSelectedCategory(null);
                setShowCreateModal(false);
                setNewCategory('');
                setEditAmount(''); // Clear edit amount after saving
            } else {
                Alert.alert("Error", res.data.message || "Failed to save budget limit.");
            }
        } catch (error) {
            console.log("[Budget Save Error]", error);
            Alert.alert("Error", "Could not connect to server to save budget.");
        } finally {
            setSaving(false);
        }
    };

    // Calculate totals for Hero Header
    const totalSpent = budgets.reduce((sum, b) => sum + (b.spent_amount || 0), 0);
    const totalLimit = budgets.reduce((sum, b) => sum + (b.budget_amount || 0), 0);
    const totalPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
    const isTotalOver = totalPct > 100;

    // --- Premium Insights Footer Logic ---
    const PremiumFooter = () => {
        if (loading || budgets.length === 0) return null;

        const remaining = Math.max(totalLimit - totalSpent, 0);

        let iconName = "assistant-photo";
        let iconColor = "#D4AF37"; // Gold default
        let title = "Budget Insight";
        let message = "Set more category limits to get a complete picture of your budget.";

        if (totalLimit > 0) {
            if (isTotalOver) {
                iconName = "warning";
                iconColor = "#F44336";
                title = "Over Budget";
                message = `You are ₹${Math.round(totalSpent - totalLimit).toLocaleString()} over your total monthly allowance. Time to cut back!`;
            } else if (totalPct > 85) {
                iconName = "error-outline";
                iconColor = "#FF9800";
                title = "Approaching Limit";
                message = `You have ₹${Math.round(remaining).toLocaleString()} left for the month. Be careful with your spending.`;
            } else {
                iconName = "check-circle";
                iconColor = "#4CAF50";
                title = "On Track";
                message = `Great job! You have ₹${Math.round(remaining).toLocaleString()} remaining in your total budget workspace.`;
            }
        }

        return (
            <View style={styles.footerContainer}>
                <View style={[styles.footerIconWrapper, { backgroundColor: `${iconColor}20` }]}>
                    <MaterialIcons name={iconName} size={28} color={iconColor} />
                </View>
                <View style={styles.footerTextWrapper}>
                    <Text style={styles.footerTitle}>{title}</Text>
                    <Text style={styles.footerMessage}>{message}</Text>
                </View>
            </View>
        );
    };

    if (loading && budgets.length === 0) {
        return (
            <SafeAreaView style={[styles.container, { padding: SPACING.lg, paddingTop: 40 }]}>
                <BudgetSkeleton />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>

            {/* --- Modals --- */}
            {/* Month Picker */}
            <Modal visible={showMonthPicker} animationType="fade" transparent={true}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select Month</Text>
                            <TouchableOpacity onPress={() => setShowMonthPicker(false)}>
                                <MaterialIcons name="close" size={24} color={COLORS.text} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.yearSelector}>
                            <TouchableOpacity onPress={() => setSelectedYear(prev => prev - 1)}>
                                <MaterialIcons name="chevron-left" size={28} color={COLORS.primary} />
                            </TouchableOpacity>
                            <Text style={styles.yearText}>{selectedYear}</Text>
                            <TouchableOpacity onPress={() => setSelectedYear(prev => prev + 1)}>
                                <MaterialIcons name="chevron-right" size={28} color={COLORS.primary} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.monthGrid}>
                            {MONTHS.map((monthStr, index) => {
                                const monthNum = index + 1;
                                const isSelected = monthNum === selectedMonth;
                                return (
                                    <TouchableOpacity
                                        key={monthStr}
                                        style={[styles.monthItem, isSelected && styles.monthItemSelected]}
                                        onPress={() => {
                                            setSelectedMonth(monthNum);
                                            setShowMonthPicker(false);
                                        }}
                                    >
                                        <Text style={[styles.monthItemText, isSelected && styles.monthItemTextSelected]}>
                                            {monthStr}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Create Budget Plan Modal */}
            <Modal visible={showCreateModal} animationType="slide" transparent={true}>
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalContent, { marginTop: 'auto', marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, width: '100%', maxHeight: '80%' }]}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalTitle}>Create Budget Plan</Text>
                                <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 2 }}>
                                    Select a category and set a limit
                                </Text>
                            </View>
                            <TouchableOpacity onPress={() => { setShowCreateModal(false); setNewCategory(''); setEditAmount(''); }} disabled={saving}>
                                <MaterialIcons name="close" size={24} color={COLORS.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ marginBottom: SPACING.md }}>
                            <Text style={styles.inputLabel}>Select Category</Text>
                            <View style={styles.categoryChipContainer}>
                                {ALL_CATEGORIES.map((cat) => (
                                    <TouchableOpacity
                                        key={cat}
                                        style={[
                                            styles.catChip,
                                            newCategory === cat && styles.catChipActive
                                        ]}
                                        onPress={() => setNewCategory(cat)}
                                    >
                                        <Text style={[
                                            styles.catChipText,
                                            newCategory === cat && styles.catChipTextActive
                                        ]}>{cat}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={styles.inputLabel}>Or type custom category</Text>
                            <TextInput
                                style={styles.textInputFull}
                                value={newCategory}
                                onChangeText={setNewCategory}
                                placeholder="E.g., Pet Supplies"
                                placeholderTextColor={COLORS.textMuted}
                            />

                            <Text style={styles.inputLabel}>Monthly Limit</Text>
                            <View style={[styles.inputContainer, { marginBottom: SPACING.lg }]}>
                                <Text style={styles.currencySymbol}>₹</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={editAmount}
                                    onChangeText={setEditAmount}
                                    keyboardType="numeric"
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textMuted}
                                    editable={!saving}
                                />
                            </View>

                            <TouchableOpacity
                                style={[
                                    styles.saveButton,
                                    (saving || !newCategory || !editAmount) && { opacity: 0.5 }
                                ]}
                                onPress={handleSaveBudget}
                                disabled={saving || !newCategory || !editAmount}
                            >
                                {saving ? (
                                    <ActivityIndicator color="white" size="small" />
                                ) : (
                                    <Text style={styles.saveButtonText}>Create Plan</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Edit Budget Limit Modal */}
            <Modal visible={!!selectedCategory} animationType="slide" transparent={true}>
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalContent, { marginTop: 'auto', marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, width: '100%' }]}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalTitle}>Set Budget Limit</Text>
                                <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 2 }}>
                                    {selectedCategory?.category}
                                </Text>
                            </View>
                            <TouchableOpacity onPress={() => setSelectedCategory(null)} disabled={saving}>
                                <MaterialIcons name="close" size={24} color={COLORS.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.inputContainer}>
                            <Text style={styles.currencySymbol}>₹</Text>
                            <TextInput
                                style={styles.amountInput}
                                value={editAmount}
                                onChangeText={setEditAmount}
                                keyboardType="numeric"
                                placeholder="0.00"
                                placeholderTextColor={COLORS.textMuted}
                                autoFocus={true}
                                editable={!saving}
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.saveButton, saving && { opacity: 0.7 }]}
                            onPress={handleSaveBudget}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator color="white" size="small" />
                            ) : (
                                <Text style={styles.saveButtonText}>Save Limit</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
            {/* --- End Modals --- */}

            <ScrollView contentContainerStyle={styles.scrollContent}>

                {/* Hero Section */}
                <View style={styles.heroSection}>
                    <View style={styles.proBadgeContainer}>
                        <MaterialIcons name="workspace-premium" size={14} color="#D4AF37" />
                        <Text style={styles.proBadgeText}>PRO</Text>
                    </View>
                    <View style={styles.heroIconWrapper}>
                        <MaterialIcons name="account-balance-wallet" size={40} color="#D4AF37" />
                    </View>
                    <Text style={styles.heroTitle}>Budget Tracker</Text>

                    {/* Date Filter Button */}
                    <TouchableOpacity
                        style={styles.dateFilterBtn}
                        onPress={() => setShowMonthPicker(true)}
                    >
                        <Text style={styles.dateFilterText}>
                            {MONTHS[selectedMonth - 1]} {selectedYear}
                        </Text>
                        <MaterialIcons name="arrow-drop-down" size={20} color="white" />
                    </TouchableOpacity>

                    {/* Overall Progress Block within Hero */}
                    <View style={styles.heroProgressBlock}>
                        <View style={styles.heroProgressHeader}>
                            <Text style={styles.heroProgressLabel}>Monthly Allowance</Text>
                            <Text style={styles.heroProgressPct}>{Math.min(totalPct, 100).toFixed(0)}%</Text>
                        </View>

                        {/* Huge Progress Bar */}
                        <View style={styles.heroTrack}>
                            <View
                                style={[
                                    styles.heroFill,
                                    {
                                        width: `${Math.min(totalPct, 100)}%`,
                                        backgroundColor: isTotalOver ? '#F44336' : '#D4AF37'
                                    }
                                ]}
                            />
                        </View>

                        <View style={styles.heroProgressFooter}>
                            <Text style={styles.heroFooterAmount}>₹{Math.round(totalSpent).toLocaleString()} spent</Text>
                            <Text style={styles.heroFooterAmount}>₹{Math.round(totalLimit).toLocaleString()} limit</Text>
                        </View>
                    </View>
                </View>

                {/* Category List */}
                <View style={styles.listContainer}>
                    <View style={styles.listHeaderRow}>
                        <View>
                            <Text style={styles.sectionTitle}>Category Limits</Text>
                            <Text style={styles.subtitleHint}>Tap to edit limits</Text>
                        </View>

                        {/* New Create Button */}
                        <TouchableOpacity
                            style={styles.createBtn}
                            onPress={() => {
                                setNewCategory('');
                                setEditAmount('');
                                setShowCreateModal(true);
                            }}
                        >
                            <MaterialIcons name="add" size={18} color="white" />
                            <Text style={styles.createBtnText}>Create Plan</Text>
                        </TouchableOpacity>
                    </View>

                    {budgets.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="category" size={48} color={COLORS.border} />
                            <Text style={styles.emptyText}>No categories tracked this month.</Text>
                        </View>
                    ) : (
                        budgets.map((b, index) => {
                             const spent = b.spent_amount || 0;
                             const limit = b.budget_amount || 0;
                             const pct = limit > 0 ? (spent / limit) * 100 : 0;
                             const isOver = pct > 100;
 
                             // Visuals
                             const catStyle = getCategoryStyles(b.category);
                             const barColor = isOver ? COLORS.danger : (pct > 85 ? '#FF9800' : COLORS.success);
                             const remaining = Math.max(limit - spent, 0);
 
                             return (
                                 <TouchableOpacity
                                     key={`cat-${index}`}
                                     style={styles.categoryCard}
                                     onPress={() => {
                                         setSelectedCategory(b);
                                         setEditAmount(limit > 0 ? String(limit) : '');
                                     }}
                                 >
                                     <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                                         {/* Color-coded Icon Squircle Badge */}
                                         <View style={[styles.categoryIconBg, { backgroundColor: catStyle.bg }]}>
                                             <MaterialCommunityIcons name={catStyle.icon} size={22} color={catStyle.fg} />
                                         </View>
                                         <View style={{ flex: 1, marginLeft: 12 }}>
                                             <Text style={styles.catName}>{b.category}</Text>
                                             {limit > 0 ? (
                                                 isOver ? (
                                                     <Text style={[styles.catSubtext, { color: COLORS.danger, fontWeight: '700' }]}>
                                                         Over budget by ₹{Math.round(spent - limit).toLocaleString('en-IN')}
                                                     </Text>
                                                 ) : (
                                                     <Text style={styles.catSubtext}>
                                                         ₹{Math.round(remaining).toLocaleString('en-IN')} remaining
                                                     </Text>
                                                 )
                                             ) : (
                                                 <Text style={styles.catSubtext}>No limit set</Text>
                                             )}
                                         </View>
                                         <View style={{ alignItems: 'flex-end' }}>
                                             <Text style={styles.catRatio}>
                                                 ₹{Math.round(spent).toLocaleString('en-IN')}
                                             </Text>
                                             <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                                                 of ₹{Math.round(limit).toLocaleString('en-IN')}
                                             </Text>
                                         </View>
                                     </View>
 
                                     {/* Progress track */}
                                     <View style={styles.catTrack}>
                                         <View
                                             style={[
                                                 styles.catFill,
                                                 { width: `${Math.min(pct, 100)}%`, backgroundColor: barColor }
                                             ]}
                                         />
                                     </View>
                                 </TouchableOpacity>
                             );
                        })
                    )}
                </View>

                {/* Premium Insights Footer */}
                <PremiumFooter />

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
    // Hero Styles (Reused theme from Charts)
    heroSection: {
        alignItems: 'center',
        paddingVertical: 32,
        paddingHorizontal: SPACING.lg,
        backgroundColor: '#2ABB8C', // Brand Teal
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        elevation: 6,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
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
        letterSpacing: 1,
        marginLeft: 4,
    },
    heroIconWrapper: {
        width: 80,
        height: 80,
        borderRadius: 40,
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
        marginBottom: SPACING.sm,
    },
    dateFilterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.1)',
        paddingHorizontal: SPACING.lg,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
        marginBottom: SPACING.xl,
    },
    dateFilterText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 14,
        marginRight: 4,
    },
    // Hero Progress Block
    heroProgressBlock: {
        width: '100%',
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.lg,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.25)',
    },
    heroProgressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.sm,
    },
    heroProgressLabel: {
        color: 'rgba(255,255,255,0.85)',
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
        height: 10,
        backgroundColor: 'rgba(255,255,255,0.25)',
        borderRadius: 5,
        overflow: 'hidden',
        marginBottom: SPACING.sm,
    },
    heroFill: {
        height: '100%',
        borderRadius: 5,
        backgroundColor: '#FFFFFF',
    },
    heroProgressFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    heroFooterAmount: {
        color: 'rgba(255,255,255,0.75)',
        fontSize: 12,
    },
    // Category List Styles
    listContainer: {
        paddingHorizontal: SPACING.lg,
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
    categoryCard: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: SPACING.lg,
        marginBottom: SPACING.md,
        elevation: 2,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    categoryIconBg: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    catHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.sm,
    },
    catName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    catRatio: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.text,
    },
    catTrack: {
        width: '100%',
        height: 8,
        backgroundColor: '#F0EFEB',
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: SPACING.sm,
    },
    catFill: {
        height: '100%',
        borderRadius: 4,
    },
    catFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    catSubtext: {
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
    // Modal Styles (Filters & Inputs)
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
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: COLORS.border,
        borderRadius: BORDER_RADIUS.md,
        paddingHorizontal: SPACING.md,
        backgroundColor: '#FAFAFA',
        marginBottom: SPACING.xl,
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
    // Month picker styles
    yearSelector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        marginBottom: SPACING.md,
    },
    yearText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    monthGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    monthItem: {
        width: '30%',
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 10,
        marginBottom: SPACING.md,
        backgroundColor: 'rgba(0,0,0,0.03)',
    },
    monthItemSelected: {
        backgroundColor: COLORS.primary,
    },
    monthItemText: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    monthItemTextSelected: {
        color: 'white',
        fontWeight: 'bold',
    },
    // Create Plan Styles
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
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.text,
        marginBottom: SPACING.sm,
        marginTop: SPACING.md,
    },
    categoryChipContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginBottom: SPACING.sm,
    },
    catChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#F0EFEB',
        marginRight: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    catChipActive: {
        backgroundColor: 'rgba(212, 175, 55, 0.1)',
        borderColor: '#D4AF37',
    },
    catChipText: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    catChipTextActive: {
        color: '#D4AF37',
        fontWeight: 'bold',
    },
    textInputFull: {
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: BORDER_RADIUS.md,
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.md,
        backgroundColor: '#FAFAFA',
        fontSize: 16,
        color: COLORS.text,
    },
    // Footer Styles
    footerContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        marginVertical: SPACING.lg,
        marginHorizontal: SPACING.lg,
        padding: SPACING.lg,
        borderRadius: BORDER_RADIUS.lg,
        elevation: 10,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.1,
        shadowRadius: 15,
        borderLeftWidth: 4,
        borderLeftColor: '#D4AF37', // Gold highlight
    },
    footerIconWrapper: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.md,
    },
    footerTextWrapper: {
        flex: 1,
    },
    footerTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 4,
    },
    footerMessage: {
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 18,
    }
});

export default BudgetsScreen;
