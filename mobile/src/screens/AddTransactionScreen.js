// src/screens/AddTransactionScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView, Alert, TouchableOpacity } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import Input from '../components/Input';
import Button from '../components/Button';

const CATEGORIES = [
    "Food & Dining", "Income", "Transportation", "Entertainment", "Bills & Utilities", "Other"
];

const ACCOUNTS = ["Checking Account", "Savings Account", "Credit Card"];

const AddTransactionScreen = ({ route, navigation }) => {
    const { user } = useAuth();
    const { transaction } = route.params || {};

    const [loading, setLoading] = useState(false);

    // Determine initial type based on transaction amount or default to expense
    const initialType = transaction
        ? (transaction.type === 'income' || transaction.amount > 0 ? 'income' : 'expense')
        : 'expense';

    const [type, setType] = useState(initialType);

    // Setup initial form based on whether we are editing or creating
    const getInitialDate = () => {
        if (transaction?.date) {
            try {
                return new Date(transaction.date).toISOString().split('T')[0];
            } catch (e) {
                return new Date().toISOString().split('T')[0];
            }
        }
        return new Date().toISOString().split('T')[0];
    };

    const [form, setForm] = useState({
        description: transaction?.description || transaction?.title || '',
        amount: transaction ? String(Math.abs(transaction.amount)) : '',
        category: transaction?.category || CATEGORIES[0],
        account: transaction?.account || ACCOUNTS[0],
        date: getInitialDate()
    });

    const [errors, setErrors] = useState({});

    const validate = () => {
        let newErrors = {};
        const amountVal = parseFloat(form.amount);
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

        if (!form.description || form.description.trim().length === 0) {
            newErrors.description = 'Description is required';
        }

        if (isNaN(amountVal) || amountVal <= 0) {
            newErrors.amount = 'Enter a valid positive amount';
        }

        if (!dateRegex.test(form.date)) {
            newErrors.date = 'Use YYYY-MM-DD format';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSave = async () => {
        if (!validate()) return;

        setLoading(true);
        try {
            const userId = String(user);
            const amountVal = parseFloat(form.amount);
            const finalAmount = type === 'expense' ? -Math.abs(amountVal) : Math.abs(amountVal);

            const payload = {
                user_id: userId,
                description: String(form.description),
                amount: finalAmount,
                category: String(form.category),
                account: String(form.account),
                date: String(form.date)
            };

            const isEdit = !!transaction;

            let res;
            if (isEdit) {
                // Update existing
                res = await api.post(`/api/transactions/${transaction.id}`, payload);
            } else {
                // Create new
                res = await api.post('/api/transactions', payload);
            }

            if (res.data.success) {
                Alert.alert('Success', isEdit ? 'Transaction updated!' : 'Transaction saved!');
                // If editing, we might want to pop back to Dashboard to refresh or just go back
                navigation.navigate('Dashboard');
            }
        } catch (error) {
            console.log('[Add Transaction Error]:', error.response?.data || error.message);
            Alert.alert('Error', transaction ? 'Failed to update transaction' : 'Failed to save transaction');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.typeToggle}>
                    <TouchableOpacity
                        style={[styles.typeBtn, type === 'expense' && styles.typeBtnActiveExpense]}
                        onPress={() => setType('expense')}
                    >
                        <Text style={[styles.typeText, type === 'expense' && styles.typeTextActive]}>Expense</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.typeBtn, type === 'income' && styles.typeBtnActiveIncome]}
                        onPress={() => setType('income')}
                    >
                        <Text style={[styles.typeText, type === 'income' && styles.typeTextActive]}>Income</Text>
                    </TouchableOpacity>
                </View>

                <Input
                    label="Description"
                    placeholder="e.g. Morning Coffee"
                    value={form.description}
                    onChangeText={(v) => {
                        setForm({ ...form, description: v });
                        if (errors.description) setErrors({ ...errors, description: null });
                    }}
                    error={errors.description}
                />

                <Input
                    label="Amount (₹)"
                    placeholder="0.00"
                    keyboardType="numeric"
                    value={form.amount}
                    onChangeText={(v) => {
                        setForm({ ...form, amount: v });
                        if (errors.amount) setErrors({ ...errors, amount: null });
                    }}
                    error={errors.amount}
                />

                <Input
                    label="Date (YYYY-MM-DD)"
                    placeholder="2024-03-24"
                    value={form.date}
                    onChangeText={(v) => {
                        setForm({ ...form, date: v });
                        if (errors.date) setErrors({ ...errors, date: null });
                    }}
                    error={errors.date}
                />

                <Text style={styles.label}>Category</Text>
                <View style={styles.pickerContainer}>
                    {CATEGORIES.map(cat => (
                        <TouchableOpacity
                            key={cat}
                            style={[styles.chip, form.category === cat && styles.chipActive]}
                            onPress={() => setForm({ ...form, category: cat })}
                        >
                            <Text style={[styles.chipText, form.category === cat && styles.chipTextActive]}>{cat}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <Text style={styles.label}>Account</Text>
                <View style={styles.pickerContainer}>
                    {ACCOUNTS.map(acc => (
                        <TouchableOpacity
                            key={acc}
                            style={[styles.chip, form.account === acc && styles.chipActive]}
                            onPress={() => setForm({ ...form, account: acc })}
                        >
                            <Text style={[styles.chipText, form.account === acc && styles.chipTextActive]}>{acc}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <Button
                    title={transaction ? "Update Transaction" : "Save Transaction"}
                    onPress={handleSave}
                    loading={loading}
                    style={{ marginTop: SPACING.lg }}
                />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    scrollContent: {
        padding: SPACING.lg,
    },
    typeToggle: {
        flexDirection: 'row',
        backgroundColor: '#EBE9E1',
        borderRadius: BORDER_RADIUS.md,
        padding: 4,
        marginBottom: SPACING.xl,
    },
    typeBtn: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: BORDER_RADIUS.sm,
    },
    typeBtnActiveExpense: {
        backgroundColor: COLORS.danger,
    },
    typeBtnActiveIncome: {
        backgroundColor: COLORS.success,
    },
    typeText: {
        fontWeight: 'bold',
        color: COLORS.textMuted,
    },
    typeTextActive: {
        color: 'white',
    },
    label: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: SPACING.sm,
        marginTop: SPACING.md,
    },
    pickerContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginBottom: SPACING.md,
    },
    chip: {
        backgroundColor: COLORS.card,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 20,
        marginRight: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    chipActive: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
    },
    chipText: {
        color: COLORS.text,
        fontSize: 13,
    },
    chipTextActive: {
        color: 'white',
        fontWeight: 'bold',
    },
});

export default AddTransactionScreen;
