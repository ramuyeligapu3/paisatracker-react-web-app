// src/screens/BudgetPlanningScreen.js
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View, Text, StyleSheet, ScrollView, TouchableOpacity,
    Dimensions, Platform, ActivityIndicator, Modal, TextInput,
    KeyboardAvoidingView, Alert, PanResponder
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import CreativeLoader from '../components/CreativeLoader';
import BudgetSkeleton from '../components/BudgetSkeleton';
import { LinearGradient } from 'expo-linear-gradient';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';

const { width } = Dimensions.get('window');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CATEGORIES = [
    "Food & Dining", "Groceries", "Housing/Rent", "Transportation", "Fuel", "Income", "Entertainment", "Bills & Utilities", "Shopping", "Healthcare", "Education", "Other"
];

const getCategoryStyles = (category) => {
    const cat = category?.toLowerCase() || '';

    // Income (Green)
    if (cat.includes('income') || cat.includes('salary')) {
        return { icon: 'bank-transfer-in', bg: '#F0FDF4', fg: '#10B981' };
    }

    // Food (Orange)
    if (cat.includes('food') || cat.includes('din') || cat.includes('restaur') || cat.includes('eat')) {
        return { icon: 'silverware-fork-knife', bg: '#FFF7ED', fg: '#F97316' };
    }

    // Groceries (Amber/Yellow)
    if (cat.includes('grocer')) {
        return { icon: 'cart-outline', bg: '#FFFBEB', fg: '#F59E0B' };
    }

    // Housing (Indigo/Blue)
    if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
        return { icon: 'home-variant-outline', bg: '#EEF2FF', fg: '#4F46E5' };
    }

    // Transportation (Red)
    if (cat.includes('transport') || cat.includes('car') || cat.includes('taxi') || cat.includes('uber') || cat.includes('travel')) {
        return { icon: 'car-side', bg: '#FEF2F2', fg: '#EF4444' };
    }

    // Fuel (Orange/Red)
    if (cat.includes('fuel') || cat.includes('gas')) {
        return { icon: 'gas-station', bg: '#FFF7ED', fg: '#F97316' };
    }

    // Shopping (Rose/Pink)
    if (cat.includes('shop') || cat.includes('cloth') || cat.includes('buy') || cat.includes('amazon')) {
        return { icon: 'shopping-outline', bg: '#FFF1F2', fg: '#E11D48' };
    }

    // Utilities & Bills (Blue)
    if (cat.includes('bill') || cat.includes('utilit') || cat.includes('phone') || cat.includes('internet')) {
        return { icon: 'receipt', bg: '#EFF6FF', fg: '#2563EB' };
    }

    // Entertainment (Cyan/Teal)
    if (cat.includes('entertain') || cat.includes('mov') || cat.includes('film') || cat.includes('game') || cat.includes('netflix')) {
        return { icon: 'gamepad-variant-outline', bg: '#F0FDFA', fg: '#0D9488' };
    }

    // Health (Rose/Pink)
    if (cat.includes('health') || cat.includes('med') || cat.includes('doctor') || cat.includes('hospital')) {
        return { icon: 'medical-bag', bg: '#FFF1F2', fg: '#E11D48' };
    }

    // Education (Purple)
    if (cat.includes('edu') || cat.includes('school') || cat.includes('book') || cat.includes('learn')) {
        return { icon: 'school-outline', bg: '#F5F3FF', fg: '#7C3AED' };
    }

    // Savings & Investment (Sky)
    if (cat.includes('save') || cat.includes('invest') || cat.includes('stock') || cat.includes('fund')) {
        return { icon: 'piggy-bank-outline', bg: '#F0F9FF', fg: '#0EA5E9' };
    }

    // Default (Grey Theme)
    return { icon: 'tag-outline', bg: '#F9FAFB', fg: '#6B7280' };
};

const CategoryPickerModal = ({ visible, onClose, onSelect, currentCategory }) => {
    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.modalOverlay}>
                <View style={[styles.pickerContainer, { paddingHorizontal: 0 }]}>
                    <View style={[styles.pickerHeader, { paddingHorizontal: 24 }]}>
                        <Text style={styles.pickerTitle}>Select Category</Text>
                        <TouchableOpacity onPress={onClose}>
                            <Feather name="x" size={24} color="#1E232C" />
                        </TouchableOpacity>
                    </View>
                    <ScrollView showsVerticalScrollIndicator={false}>
                        <View style={styles.categoryGrid}>
                            {CATEGORIES.map((cat) => {
                                const cfg = getCategoryStyles(cat);
                                return (
                                    <TouchableOpacity
                                        key={cat}
                                        style={[
                                            styles.categoryItem,
                                            currentCategory === cat && styles.selectedCategoryItem
                                        ]}
                                        onPress={() => {
                                            onSelect(cat);
                                            onClose();
                                        }}
                                    >
                                        <View style={[styles.categoryIconContainer, { backgroundColor: cfg.bg }]}>
                                            <MaterialCommunityIcons name={cfg.icon} size={28} color={cfg.fg} />
                                        </View>
                                        <Text style={styles.categoryItemText} numberOfLines={1}>{cat}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const BudgetPlanningScreen = ({ navigation }) => {
    const insets = useSafeAreaInsets();
    const now = new Date();

    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [budgets, setBudgets] = useState([]);
    const [totalMonthlyLimit, setTotalMonthlyLimit] = useState(0);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Modal States
    const [showManageModal, setShowManageModal] = useState(false);
    const [modalBudgets, setModalBudgets] = useState([]);
    const [modalTotalLimit, setModalTotalLimit] = useState('');

    // Add Budget Modal States
    const [showAddModal, setShowAddModal] = useState(false);
    const [showCatPicker, setShowCatPicker] = useState(false);
    const [addAmount, setAddAmount] = useState('');
    const [addCategory, setAddCategory] = useState(null);
    const [budgetPeriod, setBudgetPeriod] = useState('Monthly'); // 'Monthly' or 'Weekly'
    const [alertThreshold, setAlertThreshold] = useState(80);

    const trackRef = useRef(null);
    const trackLayoutRef = useRef({ x: 0, width: 250 });

    const onTrackLayout = () => {
        trackRef.current?.measureInWindow((x, y, width, height) => {
            if (width > 0) {
                trackLayoutRef.current = { x, width };
            }
        });
    };

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderGrant: (evt, gestureState) => {
                const touchX = evt.nativeEvent.pageX;
                const { x, width } = trackLayoutRef.current;
                let percentage = Math.round(((touchX - x) / width) * 100);
                percentage = Math.max(0, Math.min(100, percentage));
                setAlertThreshold(percentage);
            },
            onPanResponderMove: (evt, gestureState) => {
                const touchX = evt.nativeEvent.pageX;
                const { x, width } = trackLayoutRef.current;
                let percentage = Math.round(((touchX - x) / width) * 100);
                percentage = Math.max(0, Math.min(100, percentage));
                setAlertThreshold(percentage);
            },
        })
    ).current;

    const fetchBudgets = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.get('/api/budgets', {
                params: { month: selectedMonth, year: selectedYear }
            });
            if (res.data.success) {
                const allData = res.data.data || [];
                // Filter out the internal __TOTAL__ category
                const categories = allData.filter(b => b.category !== '__TOTAL__');
                const totalItem = allData.find(b => b.category === '__TOTAL__');

                setBudgets(categories);
                setTotalMonthlyLimit(totalItem ? totalItem.budget_amount : 0);
            }
        } catch (err) {
            console.error('[Budget Fetch Error]:', err);
        } finally {
            setLoading(false);
        }
    }, [selectedMonth, selectedYear]);

    useEffect(() => {
        fetchBudgets();
    }, [fetchBudgets]);

    const openManageModal = () => {
        setModalBudgets(JSON.parse(JSON.stringify(budgets)));
        setModalTotalLimit(totalMonthlyLimit.toString());
        setShowManageModal(true);
    };

    const handleSaveAll = async () => {
        try {
            setSaving(true);

            // 1. Prepare bulk update payload
            const bulkBudgets = modalBudgets.map(b => ({
                category: b.category,
                amount: parseFloat(b.budget_amount) || 0
            }));

            // 2. Call bulk update API
            await api.post('/api/budgets/bulk', {
                month: selectedMonth,
                year: selectedYear,
                budgets: bulkBudgets
            });

            await fetchBudgets();
            setShowManageModal(false);
        } catch (err) {
            Alert.alert("Error", "Failed to save budgets");
        } finally {
            setSaving(false);
        }
    };

    const handleCreateBudget = async () => {
        if (!addAmount || parseFloat(addAmount) <= 0 || !addCategory) {
            Alert.alert("Error", "Please enter a valid amount and select a category.");
            return;
        }

        try {
            setSaving(true);
            const res = await api.put('/api/budgets', {
                category: addCategory,
                month: selectedMonth,
                year: selectedYear,
                amount: parseFloat(addAmount),
                alert_threshold: alertThreshold
            });
            if (res.data.success) {
                await fetchBudgets();
                setShowAddModal(false);
                // Reset states
                setAddAmount('');
                setAddCategory(null);
                setBudgetPeriod('Monthly');
                setAlertThreshold(80);
            }
        } catch (err) {
            Alert.alert("Error", "Failed to create budget");
        } finally {
            setSaving(false);
        }
    };

    const changeMonth = (delta) => {
        let newMonth = selectedMonth + delta;
        let newYear = selectedYear;
        if (newMonth > 12) { newMonth = 1; newYear++; }
        else if (newMonth < 1) { newMonth = 12; newYear--; }
        setSelectedMonth(newMonth);
        setSelectedYear(newYear);
    };

    const totalSpent = budgets.reduce((sum, b) => sum + (b.spent_amount || 0), 0);
    const displayTotalLimit = totalMonthlyLimit || budgets.reduce((sum, b) => sum + (b.budget_amount || 0), 0);
    const leftToSpend = displayTotalLimit - totalSpent;
    const totalPercentage = displayTotalLimit > 0 ? (totalSpent / displayTotalLimit) * 100 : 0;

    const allocatedSumTotal = budgets.reduce((sum, b) => sum + (b.budget_amount || 0), 0);
    const unallocatedAmount = (totalMonthlyLimit || 0) - allocatedSumTotal;

    const allocatedSum = modalBudgets.reduce((sum, b) => sum + (parseFloat(b.budget_amount) || 0), 0);
    const remainingToAllocate = (parseFloat(modalTotalLimit) || 0) - allocatedSum;

    const renderHeader = () => (
        <View style={styles.header}>
            <View style={styles.headerTitleRow}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerIconButton}>
                    <Feather name="arrow-left" size={24} color="#1E232C" />
                </TouchableOpacity>
                <Text style={styles.mainTitle}>Budget</Text>
                <TouchableOpacity
                    style={styles.headerIconButton}
                    onPress={() => setShowAddModal(true)}
                >
                    <Feather name="plus" size={24} color="#1E232C" />
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderSummaryCard = () => {
        const isOver = totalSpent > displayTotalLimit;
        const badgeColor = isOver ? '#EF4444' : (totalPercentage > 80 ? '#F97316' : '#FFFFFF');
        const badgeBg = isOver ? '#FEF2F2' : (totalPercentage > 80 ? '#FFF7ED' : 'rgba(255, 255, 255, 0.2)');

        return (
            <LinearGradient
                colors={['#06402B', '#2ABB8C', '#28C794']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.overallBudgetCard}
            >
                {/* Decorative Background Elements */}
                <View style={styles.heroDeco1} />
                <View style={styles.heroDeco2} />
                <View style={styles.overallTopRow}>
                    <View style={styles.cardNavRow}>
                        <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.cardNavBtn}>
                            <Feather name="chevron-left" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                        <Text style={styles.cardMonthText}>{MONTHS[selectedMonth - 1].substring(0, 3)} {selectedYear}</Text>
                        <TouchableOpacity onPress={() => changeMonth(1)} style={styles.cardNavBtn}>
                            <Feather name="chevron-right" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                    <View style={[styles.percentageBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.percentageBadgeText, { color: badgeColor }]}>{Math.round(totalPercentage)}% Used</Text>
                    </View>
                </View>

                <Text style={[styles.overallAmount, { color: '#FFFFFF' }]}>₹{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                <Text style={[styles.plannedText, { color: 'rgba(255, 255, 255, 0.7)' }]}>of ₹{displayTotalLimit.toLocaleString()} planned</Text>

                <View style={[styles.overallProgressTrack, { backgroundColor: 'rgba(255, 255, 255, 0.2)' }]}>
                    <View
                        style={[
                            styles.overallProgressFill,
                            {
                                width: `${Math.min(totalPercentage, 100)}%`,
                                backgroundColor: isOver ? '#EF4444' : '#FFFFFF'
                            }
                        ]}
                    />
                </View>

                <View style={styles.overallFooter}>
                    <View>
                        <Text style={[styles.footerLabel, { color: 'rgba(255, 255, 255, 0.6)' }]}>Remaining</Text>
                        <Text style={[styles.footerValue, { color: '#FFFFFF' }]}>₹{Math.max(0, leftToSpend).toLocaleString()}</Text>
                    </View>
                    {unallocatedAmount > 0 && (
                        <View style={{ alignItems: 'center' }}>
                            <Text style={[styles.footerLabel, { color: 'rgba(255, 255, 255, 0.6)' }]}>To Plan</Text>
                            <Text style={[styles.footerValue, { color: '#FCD34D' }]}>₹{unallocatedAmount.toLocaleString()}</Text>
                        </View>
                    )}
                    <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.footerLabel, { color: 'rgba(255, 255, 255, 0.6)' }]}>Status</Text>
                        <Text style={[styles.footerValue, { color: isOver ? '#FECACA' : '#D1FAE5' }]}>
                            {isOver ? 'Over Budget' : 'On Track'}
                        </Text>
                    </View>
                </View>
            </LinearGradient>
        );
    };

    const renderCategoryCard = (category) => {
        const styles_cfg = getCategoryStyles(category.category);
        const percentage = category.budget_amount > 0 ? (category.spent_amount / category.budget_amount) * 100 : 0;
        const isOver = category.spent_amount > category.budget_amount;
        const remaining = category.budget_amount - category.spent_amount;
        const isNearing = !isOver && percentage > 80;

        return (
            <TouchableOpacity
                key={category.category}
                style={styles.catCard}
                onPress={openManageModal}
            >
                <View style={styles.catCardInner}>
                    <View style={[styles.catIconBox, { backgroundColor: styles_cfg.bg }]}>
                        <MaterialCommunityIcons name={styles_cfg.icon} size={22} color={styles_cfg.fg} />
                    </View>
                    <View style={styles.catMiddle}>
                        <Text style={styles.catTitle}>{category.category}</Text>
                        <Text style={styles.catRatio}>₹{category.spent_amount.toLocaleString()} / ₹{category.budget_amount.toLocaleString()}</Text>
                    </View>
                    <View style={styles.catRight}>
                        <Text style={[styles.catRightValue, isOver && styles.errorText]}>
                            {isOver ? `-₹${Math.abs(remaining).toLocaleString()}` : `₹${remaining.toLocaleString()}`}
                        </Text>
                        <Text style={[styles.catRightLabel, isOver && styles.errorText]}>
                            {isOver ? 'Over budget' : 'Left'}
                        </Text>
                    </View>
                </View>

                {isNearing && (
                    <Text style={styles.warningText}>Nearing budget limit</Text>
                )}

                <View style={styles.catTrack}>
                    <View
                        style={[
                            styles.catFill,
                            {
                                width: `${Math.min(percentage, 100)}%`,
                                backgroundColor: isOver ? '#EF4444' : (percentage > 80 ? '#F97316' : '#3B82F6')
                            }
                        ]}
                    />
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            {renderHeader()}

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContainer}>
                {loading ? (
                    <BudgetSkeleton />
                ) : (
                    <>
                        {renderSummaryCard()}

                        <View style={styles.sectionHead}>
                            <Text style={styles.sectionTitle}>My Categories</Text>
                            <TouchableOpacity onPress={openManageModal}>
                                <Text style={styles.manageLink}>Manage</Text>
                            </TouchableOpacity>
                        </View>

                        {budgets.length === 0 ? (
                            <View style={styles.emptyWrap}>
                                <Text style={styles.emptyText}>No categories planned yet.</Text>
                            </View>
                        ) : (
                            budgets.map(renderCategoryCard)
                        )}
                    </>
                )}
            </ScrollView>

            {/* Manage Budgets Modal */}
            <Modal visible={showManageModal} animationType="slide">
                <SafeAreaView style={styles.manageModalContainer}>
                    <View style={styles.manageModalHeader}>
                        <TouchableOpacity onPress={() => setShowManageModal(false)}>
                            <Text style={styles.modalNavAction}>Cancel</Text>
                        </TouchableOpacity>
                        <Text style={styles.modalNavTitle}>Edit Budgets</Text>
                        <TouchableOpacity onPress={handleSaveAll} disabled={saving}>
                            {saving ? <ActivityIndicator size="small" color="#2196F3" /> : <Text style={[styles.modalNavAction, styles.saveAction]}>Save</Text>}
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={styles.manageModalContent} showsVerticalScrollIndicator={false}>
                        <View style={[styles.manageRemainingBanner, { backgroundColor: remainingToAllocate < 0 ? '#FEF2F2' : '#F0FDF4' }]}>
                            <View style={styles.manageRemainingRow}>
                                <View style={[styles.statusDot, { backgroundColor: remainingToAllocate < 0 ? '#EF4444' : '#10B981', marginRight: 8 }]} />
                                <Text style={styles.manageRemainingLabel}>
                                    {remainingToAllocate < 0 ? 'OVER ALLOCATED' : 'REMAINING TO PLAN'}
                                </Text>
                            </View>
                            <Text style={[styles.manageRemainingAmount, { color: remainingToAllocate < 0 ? '#EF4444' : '#10B981' }]}>
                                ₹{Math.abs(remainingToAllocate).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Text>
                        </View>

                        {modalBudgets.map((item, index) => {
                            const cfg = getCategoryStyles(item.category);
                            return (
                                <View key={item.category} style={styles.manageItemCard}>
                                    <MaterialCommunityIcons name="drag-vertical" size={24} color="#94A3B8" />
                                    <View style={[styles.manageIconBox, { backgroundColor: cfg.bg }]}>
                                        <MaterialCommunityIcons name={cfg.icon} size={20} color={cfg.fg} />
                                    </View>
                                    <Text style={styles.manageItemTitle} numberOfLines={1}>{item.category}</Text>
                                    <View style={styles.itemInputBox}>
                                        <Text style={styles.itemCurrency}>₹</Text>
                                        <TextInput
                                            style={styles.itemAmountInput}
                                            value={item.budget_amount.toString()}
                                            onChangeText={(val) => {
                                                const filtered = val.replace(/[^0-9.]/g, '');
                                                const newBudgets = [...modalBudgets];
                                                newBudgets[index].budget_amount = filtered === '' ? 0 : parseFloat(filtered) || 0;
                                                setModalBudgets(newBudgets);
                                            }}
                                            keyboardType="decimal-pad"
                                        />
                                    </View>
                                    <TouchableOpacity onPress={() => {
                                        setModalBudgets(modalBudgets.filter((_, i) => i !== index));
                                    }}>
                                        <MaterialCommunityIcons name="minus-circle-outline" size={24} color="#EF4444" />
                                    </TouchableOpacity>
                                </View>
                            );
                        })}
                    </ScrollView>
                </SafeAreaView>
            </Modal>

            {/* Add Budget Modal */}
            <Modal visible={showAddModal} animationType="slide">
                <SafeAreaView style={styles.addModalContainer}>
                    <View style={styles.addModalHeader}>
                        <TouchableOpacity onPress={() => setShowAddModal(false)} style={styles.addModalIconBtn}>
                            <Feather name="arrow-left" size={20} color="#1E293B" />
                        </TouchableOpacity>
                        <Text style={styles.addModalTitle}>Add Budget</Text>
                        <View style={{ width: 40 }} />
                    </View>

                    <ScrollView contentContainerStyle={styles.addModalContent} showsVerticalScrollIndicator={false}>
                        <View style={styles.amountSection}>
                            <Text style={styles.sectionLabel}>TOTAL AMOUNT</Text>
                            <View style={styles.amountInputRow}>
                                <Text style={styles.amountSymbol}>₹</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={addAmount}
                                    onChangeText={(v) => {
                                        const filtered = v.replace(/[^0-9.]/g, '');
                                        setAddAmount(filtered);
                                    }}
                                    keyboardType="decimal-pad"
                                    placeholder="0.00"
                                    autoFocus={true}
                                />
                            </View>
                        </View>

                        <View style={styles.inputSection}>
                            <Text style={styles.sectionLabel}>CATEGORY</Text>
                            <TouchableOpacity style={styles.categoryPicker} onPress={() => setShowCatPicker(true)}>
                                <View style={styles.pickerIconBox}>
                                    <MaterialCommunityIcons name="grid-large" size={20} color="#10B981" />
                                </View>
                                <Text style={[styles.pickerText, !addCategory && { color: '#94A3B8' }]}>
                                    {addCategory || "Select Category"}
                                </Text>
                                <Feather name="chevron-down" size={20} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.inputSection}>
                            <Text style={styles.sectionLabel}>BUDGET PERIOD</Text>
                            <View style={styles.periodRow}>
                                <TouchableOpacity
                                    style={[styles.periodBtn, styles.periodBtnActive]}
                                    disabled={true}
                                >
                                    <Text style={[styles.periodBtnText, styles.periodBtnTextActive]}>Monthly</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.inputSection}>
                            <View style={styles.thresholdRow}>
                                <Text style={styles.sectionLabel}>ALERT THRESHOLD</Text>
                                <Text style={styles.thresholdValue}>{alertThreshold}%</Text>
                            </View>
                            <View style={styles.sliderContainer} {...panResponder.panHandlers}>
                                <Text style={styles.sliderHint}>Receive alert at</Text>
                                <View ref={trackRef} onLayout={onTrackLayout} style={styles.track}>
                                    <View style={[styles.fill, { width: `${alertThreshold}%` }]} />
                                    <View style={[styles.thumb, { left: `${alertThreshold}%` }]} />
                                </View>
                                <View style={styles.sliderLabels}>
                                    <Text style={styles.sliderEdge}>0%</Text>
                                    <Text style={styles.sliderEdge}>100%</Text>
                                </View>
                            </View>
                        </View>

                        <TouchableOpacity style={styles.createBtn} onPress={handleCreateBudget} disabled={saving}>
                            {saving ? <ActivityIndicator color="#FFF" /> : (
                                <>
                                    <Feather name="check" size={20} color="#FFF" style={{ marginRight: 8 }} />
                                    <Text style={styles.createBtnText}>Create Budget</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </ScrollView>

                    <CategoryPickerModal
                        visible={showCatPicker}
                        onClose={() => setShowCatPicker(false)}
                        onSelect={setAddCategory}
                        currentCategory={addCategory}
                    />
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F7F6F2', // Warm Eggshell matching the rest of the application
    },
    header: {
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 15,
    },
    headerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    mainTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#1E232C',
        marginLeft: 15,
        flex: 1,
    },
    headerIconButton: {
        padding: 5,
    },
    navRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerMonthText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
        marginHorizontal: 12,
    },
    cardNavRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        borderRadius: 12,
        paddingHorizontal: 4,
        paddingVertical: 2,
    },
    cardNavBtn: {
        padding: 6,
    },
    cardMonthText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FFFFFF',
        marginHorizontal: 8,
        textTransform: 'uppercase',
    },
    scrollContainer: {
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 40,
    },
    overallBudgetCard: {
        borderRadius: 24,
        padding: 24,
        marginBottom: SPACING.md,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        elevation: 6,
        shadowColor: '#0F5132',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
    },
    heroDeco1: {
        position: 'absolute',
        top: -50,
        right: -30,
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    heroDeco2: {
        position: 'absolute',
        bottom: 20,
        left: -40,
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
    },
    overallTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    overallLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#64748B',
        letterSpacing: 1,
    },
    percentageBadge: {
        backgroundColor: '#FFF7ED',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
    },
    percentageBadgeText: {
        fontSize: 12,
        color: '#F97316',
        fontWeight: '700',
    },
    overallAmount: {
        fontSize: 34,
        fontWeight: '800',
        color: '#0F172A',
        marginTop: 16,
    },
    plannedText: {
        fontSize: 14,
        color: '#64748B',
        marginTop: 4,
        fontWeight: '500',
    },
    overallProgressTrack: {
        height: 10,
        backgroundColor: '#F1F5F9',
        borderRadius: 5,
        marginTop: 24,
        overflow: 'hidden',
    },
    overallProgressFill: {
        height: '100%',
        backgroundColor: '#F97316',
        borderRadius: 5,
    },
    overallFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 16,
    },
    footerLabel: {
        fontSize: 13,
        color: '#94A3B8',
        fontWeight: '500',
    },
    footerValue: {
        color: '#334155',
        fontWeight: '800',
        fontSize: 14,
    },
    sectionHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 32,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1E293B',
    },
    manageLink: {
        fontSize: 14,
        color: '#10B981',
        fontWeight: '700',
    },
    catCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#1E293B',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.04,
        shadowRadius: 12,
        elevation: 2,
    },
    catCardInner: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    catIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    catMiddle: {
        flex: 1,
    },
    catTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
        letterSpacing: -0.2,
    },
    catRatio: {
        fontSize: 12,
        color: '#94A3B8',
        marginTop: 2,
        fontWeight: '500',
    },
    catRight: {
        alignItems: 'flex-end',
    },
    catRightValue: {
        fontSize: 16,
        fontWeight: '800',
        color: '#1E293B',
    },
    catRightLabel: {
        fontSize: 12,
        color: '#94A3B8',
        marginTop: 2,
        fontWeight: '500',
    },
    warningText: {
        fontSize: 12,
        color: '#F97316',
        fontWeight: '700',
        marginTop: 12,
    },
    errorText: {
        color: '#EF4444',
    },
    catTrack: {
        height: 6,
        backgroundColor: '#F8FAFC',
        borderRadius: 3,
        marginTop: 14,
        overflow: 'hidden',
    },
    catFill: {
        height: '100%',
        borderRadius: 3,
    },
    centerLoader: { paddingVertical: 100, alignItems: 'center' },
    emptyWrap: { paddingVertical: 40, alignItems: 'center' },
    emptyText: { color: '#94A3B8', fontSize: 14 },
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    modalSheet: {
        backgroundColor: '#FFF',
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        padding: 24,
        paddingBottom: Platform.OS === 'ios' ? 44 : 24,
    },
    modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
    sheetTitle: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
    inputField: { marginBottom: 20 },
    fieldLabel: { fontSize: 14, fontWeight: '700', color: '#1E293B', marginBottom: 8 },
    textInput: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 16, fontSize: 16, color: '#1E293B', fontWeight: '600' },
    saveSheetBtn: {
        backgroundColor: '#3B82F6',
        borderRadius: 16,
        padding: 16,
        alignItems: 'center',
        marginTop: 10,
    },
    saveSheetBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },

    // Manage Budgets Modal Styles
    manageModalContainer: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    manageModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        backgroundColor: '#FFF',
        borderBottomWidth: 1,
        borderColor: '#F1F5F9',
    },
    modalNavAction: {
        fontSize: 16,
        color: '#64748B',
        fontWeight: '600',
    },
    saveAction: {
        color: '#10B981',
        fontWeight: '800',
    },
    modalNavTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#0F172A',
    },
    manageModalContent: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 40,
    },
    manageRemainingBanner: {
        borderRadius: 20,
        padding: 20,
        marginBottom: 24,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.05)',
        shadowColor: '#1E293B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.03,
        shadowRadius: 10,
        elevation: 1,
    },
    manageRemainingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    manageRemainingLabel: {
        fontSize: 12,
        fontWeight: '800',
        color: '#64748B',
        letterSpacing: 1,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    manageRemainingAmount: {
        fontSize: 28,
        fontWeight: '900',
        letterSpacing: -0.5,
    },
    manageItemCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        borderRadius: 20,
        padding: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#1E293B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.02,
        shadowRadius: 8,
        elevation: 1,
    },
    manageIconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginHorizontal: 12,
    },
    manageItemTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
    },
    itemInputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginRight: 10,
        width: 100,
    },
    itemCurrency: {
        fontSize: 14,
        fontWeight: '600',
        color: '#94A3B8',
        marginRight: 2,
    },
    itemAmountInput: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
        flex: 1,
        textAlign: 'right',
    },
    addNewBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#EFF6FF',
        borderRadius: 16,
        padding: 16,
        marginTop: 8,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#3B82F6',
    },
    addNewBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#3B82F6',
    },
    addCategoryInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        borderRadius: 16,
        padding: 12,
        marginTop: 8,
        borderWidth: 1,
        borderColor: '#3B82F6',
    },
    newCatInput: {
        flex: 1,
        fontSize: 16,
        fontWeight: '600',
        color: '#1E293B',
        paddingHorizontal: 8,
    },
    addInlineBtn: {
        backgroundColor: '#3B82F6',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 10,
        marginRight: 12,
    },
    addInlineBtnText: {
        color: '#FFF',
        fontWeight: '700',
    },

    // Add Budget Modal Styles
    addModalContainer: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    addModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        backgroundColor: '#FFF',
        borderBottomWidth: 1,
        borderColor: '#F1F5F9',
    },
    addModalIconBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F8FAFC',
        justifyContent: 'center',
        alignItems: 'center',
    },
    addModalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1E293B',
    },
    addModalContent: {
        padding: 24,
    },
    amountSection: {
        alignItems: 'center',
        marginBottom: 32,
        marginTop: 8,
    },
    sectionLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#94A3B8',
        letterSpacing: 1,
        marginBottom: 16,
    },
    amountInputRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    amountSymbol: {
        fontSize: 32,
        fontWeight: '700',
        color: '#94A3B8',
        marginRight: 4,
    },
    amountInput: {
        fontSize: 56,
        fontWeight: '800',
        color: '#1E293B',
        minWidth: 120,
        textAlign: 'center',
    },
    inputSection: {
        marginBottom: 32,
    },
    categoryPicker: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    pickerIconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#ECFDF5',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    pickerText: {
        flex: 1,
        fontSize: 16,
        fontWeight: '600',
        color: '#1E293B',
    },
    periodRow: {
        flexDirection: 'row',
        gap: 12,
    },
    periodBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        backgroundColor: '#FFF',
    },
    periodBtnActive: {
        backgroundColor: '#ECFDF5',
        borderColor: '#10B981',
    },
    periodBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#64748B',
    },
    periodBtnTextActive: {
        color: '#10B981',
    },
    thresholdRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    thresholdValue: {
        fontSize: 14,
        fontWeight: '800',
        color: '#10B981',
    },
    sliderContainer: {
        backgroundColor: '#FFF',
        padding: 20,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    sliderHint: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1E293B',
        marginBottom: 20,
    },
    track: {
        height: 6,
        backgroundColor: '#F1F5F9',
        borderRadius: 3,
        position: 'relative',
        marginBottom: 12,
    },
    fill: {
        height: '100%',
        backgroundColor: '#10B981',
    },
    thumb: {
        position: 'absolute',
        top: -7,
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: '#10B981',
        borderWidth: 3,
        borderColor: '#FFF',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 3,
        marginLeft: -10,
    },
    sliderLabels: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    sliderEdge: {
        fontSize: 12,
        fontWeight: '700',
        color: '#94A3B8',
    },
    rolloverSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 40,
    },
    rolloverTextCol: {
        flex: 1,
    },
    rolloverTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
    },
    rolloverSub: {
        fontSize: 13,
        color: '#64748B',
        marginTop: 4,
        fontWeight: '500',
    },
    switch: {
        width: 48,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#E2E8F0',
        padding: 2,
    },
    switchActive: {
        backgroundColor: '#10B981',
    },
    switchThumb: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#FFF',
    },
    switchThumbActive: {
        alignSelf: 'flex-end',
    },
    createBtn: {
        backgroundColor: '#10B981',
        borderRadius: 16,
        height: 56,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    createBtnText: {
        fontSize: 16,
        fontWeight: '800',
        color: '#FFF',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    pickerContainer: {
        backgroundColor: 'white',
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        padding: 24,
        maxHeight: '80%',
        width: '100%',
    },
    pickerHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    pickerTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: '#1E232C',
    },
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    categoryItem: {
        width: '30%',
        alignItems: 'center',
        marginBottom: 20,
        padding: 10,
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
    },
    selectedCategoryItem: {
        backgroundColor: '#F8FAFC',
        borderColor: '#10B981',
        borderWidth: 1,
    },
    categoryIconContainer: {
        width: 56,
        height: 56,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
    },
    categoryItemText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1E293B',
        textAlign: 'center',
    },
});

export default BudgetPlanningScreen;
