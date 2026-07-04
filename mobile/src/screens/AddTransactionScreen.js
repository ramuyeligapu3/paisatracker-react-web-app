// src/screens/AddTransactionScreen.js
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView, Alert, TouchableOpacity, TextInput, Dimensions, Modal, KeyboardAvoidingView, Platform, DeviceEventEmitter, ActivityIndicator, Animated } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { Feather, MaterialIcons, Ionicons } from '@expo/vector-icons';
import Button from '../components/Button';

// Graceful import — null in Expo Go, real module in dev-build APK
let ExpoSpeechRecognitionModule = null;
try {
    ExpoSpeechRecognitionModule = require('expo-speech-recognition').ExpoSpeechRecognitionModule;
} catch (e) {
    console.log('[Voice] Not available in this bundle');
}

const { width } = Dimensions.get('window');

const CATEGORIES = [
    { name: "Food & Dining", icon: "coffee", color: "#F59E0B", bg: "#FEF3C7" },
    { name: "Groceries", icon: "shopping-cart", color: "#84CC16", bg: "#ECFCCB" },
    { name: "Housing/Rent", icon: "home", color: "#3B82F6", bg: "#DBEAFE" },
    { name: "Transportation", icon: "truck", color: "#8B5CF6", bg: "#EDE9FE" },
    { name: "Fuel", icon: "zap", color: "#F43F5E", bg: "#FFE4E6" },
    { name: "Income", icon: "dollar-sign", color: "#10B981", bg: "#D1FAE5" },
    { name: "Entertainment", icon: "tv", color: "#EC4899", bg: "#FCE7F3" },
    { name: "Bills & Utilities", icon: "file-text", color: "#0284C7", bg: "#E0F2FE" },
    { name: "Shopping", icon: "shopping-bag", color: "#14B8A6", bg: "#CCFBF1" },
    { name: "Healthcare", icon: "activity", color: "#10B981", bg: "#D1FAE5" },
    { name: "Education", icon: "book", color: "#EAB308", bg: "#FEF9C3" },
    { name: "Other", icon: "more-horizontal", color: "#6B7280", bg: "#F3F4F6" }
];

const ACCOUNTS = ["Checking Account", "Savings Account", "Credit Card"];

const SelectableRow = ({ icon, iconBg, label, value, onPress, color }) => {
    const styles = getStyles();
    return (
        <TouchableOpacity style={styles.rowCard} onPress={onPress} activeOpacity={0.7}>
            <View style={[styles.rowIconContainer, { backgroundColor: iconBg }]}>
                <Feather name={icon} size={20} color={color || COLORS.primary} />
            </View>
            <Text style={styles.rowLabel}>{label}</Text>
            <View style={styles.rowValueContainer}>
                <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
                <Feather name="chevron-right" size={18} color={COLORS.textMuted} />
            </View>
        </TouchableOpacity>
    );
};

const CategoryModal = ({ visible, onClose, onSelect, currentCategory, transactionType }) => {
    const styles = getStyles();
    const visibleCategories = transactionType === 'income'
        ? CATEGORIES.filter(c => c.name === 'Income')
        : CATEGORIES.filter(c => c.name !== 'Income');

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.modalOverlayBottom}>
                <View style={styles.categoryContainer}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Select Category</Text>
                        <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn}>
                            <Feather name="x" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView showsVerticalScrollIndicator={false}>
                        <View style={styles.categoryGrid}>
                            {visibleCategories.map((cat) => (
                                <TouchableOpacity
                                    key={cat.name}
                                    style={[
                                        styles.categoryItem,
                                        currentCategory === cat.name && styles.selectedCategoryItem
                                    ]}
                                    onPress={() => {
                                        onSelect(cat.name);
                                        onClose();
                                    }}
                                >
                                    <View style={[styles.categoryIconContainer, { backgroundColor: cat.bg }]}>
                                        <Feather name={cat.icon} size={24} color={cat.color} />
                                    </View>
                                    <Text style={styles.categoryItemText} numberOfLines={1}>{cat.name}</Text>
                                </TouchableOpacity>
                            ))}
                            {Array.from({ length: (3 - (visibleCategories.length % 3)) % 3 }).map((_, i) => (
                                <View key={`spacer-${i}`} style={styles.categoryItem} />
                            ))}
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const DatePickerModal = ({ visible, onClose, onSelect, currentDate }) => {
    const styles = getStyles();
    const [viewDate, setViewDate] = useState(new Date(currentDate));
    const [selectedDate, setSelectedDate] = useState(currentDate);

    const daysOfWeek = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    const getDaysInMonth = (month, year) => new Date(year, month + 1, 0).getDate();
    const getFirstDayOfMonth = (month, year) => new Date(year, month, 1).getDay();

    const generateDays = () => {
        const month = viewDate.getMonth();
        const year = viewDate.getFullYear();
        const daysInMonth = getDaysInMonth(month, year);
        const firstDay = getFirstDayOfMonth(month, year);

        const days = [];
        // Fill empty slots for previous month
        for (let i = 0; i < firstDay; i++) {
            days.push({ day: null, key: `empty-${i}` });
        }
        // Fill actual days
        for (let i = 1; i <= daysInMonth; i++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
            days.push({ day: i, dateStr, key: dateStr });
        }
        return days;
    };

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const isCurrentMonth = viewDate.getMonth() === today.getMonth() && viewDate.getFullYear() === today.getFullYear();

    const changeMonth = (offset) => {
        // Block navigating forward past the current month
        if (offset > 0 && isCurrentMonth) return;
        const newDate = new Date(viewDate);
        newDate.setMonth(newDate.getMonth() + offset);
        setViewDate(newDate);
    };

    const isToday = (dateStr) => dateStr === todayStr;
    const isSelected = (dateStr) => dateStr === selectedDate;
    const isFuture = (dateStr) => dateStr > todayStr;

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.modalOverlayCenter}>
                <View style={styles.calendarContainer}>
                    {/* Calendar Header */}
                    <View style={styles.calendarHeader}>
                        <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.calendarNavBtn}>
                            <Feather name="chevron-left" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                        <Text style={styles.calendarMonthYear}>
                            {months[viewDate.getMonth()]} {viewDate.getFullYear()}
                        </Text>
                        <TouchableOpacity
                            onPress={() => changeMonth(1)}
                            style={[styles.calendarNavBtn, isCurrentMonth && { opacity: 0.25 }]}
                            disabled={isCurrentMonth}
                        >
                            <Feather name="chevron-right" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                    </View>

                    {/* Days of Week */}
                    <View style={styles.daysOfWeekContainer}>
                        {daysOfWeek.map((day, index) => (
                            <Text key={index} style={styles.dayOfWeekText}>{day}</Text>
                        ))}
                    </View>

                    {/* Days Grid */}
                    <View style={styles.daysGrid}>
                        {generateDays().map((item) => {
                            const future = item.day && isFuture(item.dateStr);
                            return (
                                <TouchableOpacity
                                    key={item.key}
                                    disabled={!item.day || future}
                                    style={[
                                        styles.dayCell,
                                        isSelected(item.dateStr) && styles.selectedDayCell,
                                        item.day && isToday(item.dateStr) && !isSelected(item.dateStr) && styles.todayDayCell,
                                        future && styles.futureDayCell
                                    ]}
                                    onPress={() => setSelectedDate(item.dateStr)}
                                >
                                    <Text style={[
                                        styles.dayText,
                                        isSelected(item.dateStr) && styles.selectedDayText,
                                        item.day && isToday(item.dateStr) && !isSelected(item.dateStr) && styles.todayDayText,
                                        !item.day && { color: 'transparent' },
                                        future && styles.futureDayText
                                    ]}>
                                        {item.day}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Modal Footer */}
                    <View style={styles.calendarFooter}>
                        <TouchableOpacity style={styles.calendarCancelBtn} onPress={onClose}>
                            <Text style={styles.calendarCancelText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.calendarSelectBtn}
                            onPress={() => {
                                onSelect(selectedDate);
                                onClose();
                            }}
                        >
                            <Text style={styles.calendarSelectText}>Select Date</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const AddTransactionScreen = ({ route, navigation }) => {
    const styles = getStyles();
    const { user } = useAuth();
    const { transaction } = route.params || {};
    const noteInputRef = React.useRef(null);
    const scrollViewRef = React.useRef(null);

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
        category: transaction?.category || (initialType === 'income' ? 'Income' : CATEGORIES[0].name),
        account: transaction?.account || ACCOUNTS[0],
        date: getInitialDate()
    });

    const [dateModalVisible, setDateModalVisible] = useState(false);
    const [categoryModalVisible, setCategoryModalVisible] = useState(false);
    const [successModalVisible, setSuccessModalVisible] = useState(false);
    const [errors, setErrors] = useState({});
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiLoading, setAiLoading] = useState(false);

    // Voice Speech Recognition setup
    const [isRecordingVoice, setIsRecordingVoice] = useState(false);
    const [voiceError, setVoiceError] = useState('');
    const voicePulseAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        let pulse;
        if (isRecordingVoice) {
            pulse = Animated.loop(
                Animated.sequence([
                    Animated.timing(voicePulseAnim, {
                        toValue: 0.3,
                        duration: 600,
                        useNativeDriver: true,
                    }),
                    Animated.timing(voicePulseAnim, {
                        toValue: 1,
                        duration: 600,
                        useNativeDriver: true,
                    })
                ])
            );
            pulse.start();
        } else {
            voicePulseAnim.setValue(1);
        }
        return () => {
            if (pulse) pulse.stop();
        };
    }, [isRecordingVoice]);

    useEffect(() => {
        if (!ExpoSpeechRecognitionModule) return;

        const startSubscription = ExpoSpeechRecognitionModule.addListener('start', () => {
            setIsRecordingVoice(true);
            setVoiceError('');
        });

        const endSubscription = ExpoSpeechRecognitionModule.addListener('end', () => {
            setIsRecordingVoice(false);
        });

        const resultSubscription = ExpoSpeechRecognitionModule.addListener('result', (event) => {
            const transcript = event.results[0]?.transcript || '';
            if (transcript) setAiPrompt(transcript);
        });

        const errorSubscription = ExpoSpeechRecognitionModule.addListener('error', (event) => {
            console.warn('[Add Transaction Voice Error]:', event.error, event.message);
            setIsRecordingVoice(false);
            const errStr = String(event.error || '');
            if (errStr !== 'no-speech' && errStr !== 'no_match') {
                setVoiceError('Could not hear you clearly. Tap mic and try again.');
                setTimeout(() => setVoiceError(''), 3000);
            }
        });

        return () => {
            startSubscription.remove();
            endSubscription.remove();
            resultSubscription.remove();
            errorSubscription.remove();
            try {
                ExpoSpeechRecognitionModule.abort();
            } catch (_) {}
        };
    }, []);

    const handleMicPress = useCallback(async () => {
        if (!ExpoSpeechRecognitionModule) {
            Alert.alert(
                '🎤 Voice Not Available',
                'Voice recognition requires the Development Build APK. Run `expo run:android` to rebuild and enable it.',
                [{ text: 'OK' }]
            );
            return;
        }
        try {
            if (isRecordingVoice) {
                await ExpoSpeechRecognitionModule.stop();
                setIsRecordingVoice(false);
            } else {
                const permissionResult = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
                if (!permissionResult.granted) {
                    Alert.alert(
                        '🎤 Permission Denied',
                        'Microphone and Speech Recognition permissions are required to use voice input.',
                        [{ text: 'OK' }]
                    );
                    return;
                }
                setAiPrompt('');
                setVoiceError('');
                await ExpoSpeechRecognitionModule.start({
                    lang: 'en-IN',
                    interimResults: true
                });
            }
        } catch (e) {
            console.warn('[Voice] start/stop error:', e);
            setIsRecordingVoice(false);
        }
    }, [isRecordingVoice]);

    const handleAiParse = async () => {
        if (!aiPrompt.trim()) return;
        setAiLoading(true);
        try {
            const res = await api.post('/api/ai/parse', { prompt: aiPrompt });
            if (res.data.success) {
                const parsed = res.data.data;

                // If AI returned a chat/error response instead of a transaction, show the message
                if (parsed.is_greeting) {
                    Alert.alert(
                        '🤖 Paisa AI',
                        parsed.greeting_response || 'Could not parse a transaction. Please include an amount, e.g. "Spent ₹350 on lunch today".',
                        [{ text: 'OK' }]
                    );
                    return;
                }

                // Valid transaction — auto-fill the form
                const newType = parsed.type || 'expense';
                setType(newType);
                setForm({
                    amount: parsed.amount ? String(parsed.amount) : '',
                    category: parsed.category || (newType === 'income' ? 'Income' : CATEGORIES[0].name),
                    account: parsed.account || ACCOUNTS[0],
                    date: parsed.date || new Date().toISOString().split('T')[0],
                    description: parsed.description || ''
                });
                setAiPrompt('');
                Alert.alert('✨ AI Autofill', 'Form auto-filled successfully! Please review and save.');
            }
        } catch (error) {
            console.log('[AI Parse Error]:', error.response?.data || error.message);
            Alert.alert('AI Error', 'Could not reach the AI service. Please try again.');
        } finally {
            setAiLoading(false);
        }
    };

    const validate = () => {
        let newErrors = {};
        const amountVal = parseFloat(form.amount);
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

        if (isNaN(amountVal) || amountVal <= 0) {
            newErrors.amount = 'Enter a valid amount';
        }

        if (!dateRegex.test(form.date)) {
            newErrors.date = 'Invalid date';
        }

        if (!form.description || form.description.trim() === '') {
            newErrors.description = 'Note is required';
        }

        setErrors(newErrors);
        if (Object.keys(newErrors).length > 0) {
            Alert.alert('Validation Error', Object.values(newErrors)[0]);
            return false;
        }
        return true;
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
                description: String(form.description) || 'Transaction',
                amount: finalAmount,
                category: String(form.category),
                account: String(form.account),
                date: String(form.date)
            };

            const isEdit = !!transaction;

            let res;
            if (isEdit) {
                res = await api.post(`/api/transactions/${transaction.id}`, payload);
            } else {
                res = await api.post('/api/transactions', payload);
            }

            if (res.data.success) {
                DeviceEventEmitter.emit('refresh_transactions');
                setSuccessModalVisible(true);
                // Wait for modal to be seen before redirecting
                setTimeout(() => {
                    setSuccessModalVisible(false);
                    navigation.reset({
                        index: 0,
                        routes: [{ name: 'MainTabs' }],
                    });
                }, 1800);
            }
        } catch (error) {
            console.log('[Add Transaction Error]:', error.response?.data || error.message);
            Alert.alert('Error', 'Failed to save transaction');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
                style={{ flex: 1 }}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
            >
                {/* Custom Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Feather name="arrow-left" size={24} color={COLORS.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>{transaction ? 'Edit' : 'Add'} Transaction</Text>
                    <View style={{ width: 40 }} />
                </View>

                <ScrollView
                    ref={scrollViewRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                >
                    {/* AI Quick Autofill */}
                    {!transaction && (
                        <View style={styles.aiHelperContainer}>
                            <View style={styles.aiHelperHeader}>
                                <Feather name="cpu" size={16} color="#2ABB8C" style={{ marginRight: 6 }} />
                                <Text style={styles.aiHelperTitle}>AI Quick Autofill</Text>
                            </View>
                            <View style={styles.aiHelperInputRow}>
                                <View style={styles.aiHelperInputWrap}>
                                    <TextInput
                                        style={styles.aiHelperInputInner}
                                        placeholder={isRecordingVoice ? "🎙️ Listening... Speak now" : "e.g. Spent 150 on coffee today"}
                                        placeholderTextColor={isRecordingVoice ? COLORS.primary : "#8391A1"}
                                        value={aiPrompt}
                                        onChangeText={setAiPrompt}
                                        editable={!isRecordingVoice}
                                    />
                                    <TouchableOpacity 
                                        style={styles.micBtn}
                                        onPress={handleMicPress}
                                    >
                                        <Animated.View style={{ opacity: voicePulseAnim }}>
                                            <Feather 
                                                name="mic" 
                                                size={18} 
                                                color={isRecordingVoice ? '#EF4444' : '#6B7280'} 
                                            />
                                        </Animated.View>
                                    </TouchableOpacity>
                                </View>
                                <TouchableOpacity 
                                    style={[styles.aiHelperBtn, aiLoading && styles.aiHelperBtnDisabled]}
                                    onPress={handleAiParse}
                                    disabled={aiLoading || isRecordingVoice}
                                >
                                    {aiLoading ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : (
                                        <Feather name="zap" size={16} color="#FFFFFF" />
                                    )}
                                </TouchableOpacity>
                            </View>
                            {voiceError ? (
                                <Text style={styles.voiceErrorText}>{voiceError}</Text>
                            ) : null}
                        </View>
                    )}

                    {/* Amount Section */}
                    <View style={styles.amountSection}>
                        <Text style={styles.amountLabel}>Enter Amount</Text>
                        <View style={styles.amountInputContainer}>
                            <Text style={styles.currencySymbol}>₹</Text>
                            <TextInput
                                style={styles.amountInput}
                                placeholder="0.00"
                                placeholderTextColor={COLORS.textMuted}
                                keyboardType="decimal-pad"
                                returnKeyType="next"
                                blurOnSubmit={false}
                                onSubmitEditing={() => noteInputRef.current?.focus()}
                                value={form.amount}
                                onChangeText={(v) => {
                                    // Allow only numbers and dots
                                    const filtered = v.replace(/[^0-9.]/g, '');
                                    setForm({ ...form, amount: filtered });
                                    if (errors.amount) setErrors({ ...errors, amount: null });
                                }}
                                autoFocus={!transaction}
                            />
                        </View>
                    </View>

                    {/* Type Selector */}
                    <View style={styles.typeSelector}>
                        {['expense', 'income'].map((t) => (
                            <TouchableOpacity
                                key={t}
                                style={[styles.typeBtn, type === t && styles.typeBtnActive]}
                                onPress={() => {
                                    setType(t);
                                    // Auto-reset category to match the new type
                                    if (t === 'income') {
                                        setForm(prev => ({ ...prev, category: 'Income' }));
                                    } else if (form.category === 'Income') {
                                        setForm(prev => ({ ...prev, category: 'Food & Dining' }));
                                    }
                                }}
                            >
                                <Text style={[styles.typeText, type === t && styles.typeTextActive]}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {/* Transaction Details */}
                    <Text style={styles.sectionHeader}>Transaction Details</Text>
                    <View style={styles.rowsContainer}>
                        <SelectableRow
                            icon={CATEGORIES.find(c => c.name === form.category)?.icon || "shopping-bag"}
                            iconBg={CATEGORIES.find(c => c.name === form.category)?.bg || "#EEF2FF"}
                            color={CATEGORIES.find(c => c.name === form.category)?.color || "#4F46E5"}
                            label="Category"
                            value={form.category}
                            onPress={() => setCategoryModalVisible(true)}
                        />

                        <SelectableRow
                            icon="calendar"
                            iconBg="#FFF7ED"
                            color="#F97316"
                            label="Date"
                            value={form.date === new Date().toISOString().split('T')[0] ? 'Today' : form.date}
                            onPress={() => setDateModalVisible(true)}
                        />

                        <SelectableRow
                            icon="credit-card"
                            iconBg="#FAF5FF"
                            color="#9333EA"
                            label="Account"
                            value={form.account}
                            onPress={() => {
                                const currentIndex = ACCOUNTS.indexOf(form.account);
                                const nextIndex = (currentIndex + 1) % ACCOUNTS.length;
                                setForm({ ...form, account: ACCOUNTS[nextIndex] });
                            }}
                        />

                        <View style={styles.rowCard}>
                            <View style={[styles.rowIconContainer, { backgroundColor: '#ECFDF5' }]}>
                                <Feather name="file-text" size={20} color="#10B981" />
                            </View>
                            <Text style={[styles.rowLabel, { flex: 0, minWidth: 60 }]}>Note *</Text>
                            <TextInput
                                style={styles.rowTextInput}
                                ref={noteInputRef}
                                placeholder="Add note (Required)..."
                                placeholderTextColor="#94A3B8"
                                value={form.description}
                                onChangeText={(val) => setForm({ ...form, description: val })}
                                returnKeyType="done"
                                onSubmitEditing={handleSave}
                                blurOnSubmit={true}
                                onFocus={() => {
                                    setTimeout(() => {
                                        scrollViewRef.current?.scrollToEnd({ animated: true });
                                    }, 150); // slight delay to ensure keyboard is open
                                }}
                            />
                        </View>
                    </View>
                </ScrollView>

                <View style={styles.footer}>
                    <Button
                        title={transaction ? "Update Transaction" : "Save Transaction"}
                        onPress={handleSave}
                        loading={loading}
                        style={styles.saveBtn}
                    />
                </View>

                <DatePickerModal
                    visible={dateModalVisible}
                    onClose={() => setDateModalVisible(false)}
                    onSelect={(date) => setForm({ ...form, date })}
                    currentDate={form.date}
                />

                <CategoryModal
                    visible={categoryModalVisible}
                    onClose={() => setCategoryModalVisible(false)}
                    onSelect={(cat) => setForm({ ...form, category: cat })}
                    currentCategory={form.category}
                    transactionType={type}
                />

                <SuccessModal
                    visible={successModalVisible}
                    onClose={() => setSuccessModalVisible(false)}
                />
            </KeyboardAvoidingView>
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
        paddingHorizontal: 20,
        paddingTop: 35,
        paddingBottom: 15,
        backgroundColor: COLORS.card,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: {
        padding: 5,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
        marginLeft: 15,
    },
    scrollContent: {
        paddingHorizontal: SPACING.lg,
        paddingBottom: SPACING.xl,
    },
    amountSection: {
        alignItems: 'center',
        paddingVertical: 20,
        minHeight: 120, // Pre-allocate space
        justifyContent: 'center',
    },
    amountLabel: {
        fontSize: 14,
        color: COLORS.textMuted,
        marginBottom: 4,
    },
    amountInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    currencySymbol: {
        fontSize: 32,
        fontWeight: '600',
        color: COLORS.textMuted,
        marginRight: 4,
        marginTop: 4,
    },
    amountInput: {
        fontSize: 54,
        fontWeight: '900',
        color: COLORS.text,
        minWidth: 100,
        textAlign: 'left',
        letterSpacing: -1,
    },
    typeSelector: {
        flexDirection: 'row',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 4,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    typeBtn: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 12,
    },
    typeBtnActive: {
        backgroundColor: '#10B981',
    },
    typeText: {
        fontSize: 15,
        fontWeight: '600',
        color: COLORS.textMuted,
    },
    typeTextActive: {
        color: '#FFFFFF',
    },
    sectionHeader: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
        marginBottom: 12,
        marginTop: 8,
    },
    rowsContainer: {
        marginBottom: 40,
    },
    rowCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    rowIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowLabel: {
        flex: 1,
        fontSize: 16,
        fontWeight: '600',
        color: COLORS.text,
        marginLeft: 16,
    },
    rowValueContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    rowValue: {
        fontSize: 14,
        color: COLORS.textMuted,
        marginRight: 8,
        maxWidth: 120,
    },
    noteContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    rowTextInput: {
        fontSize: 16,
        color: COLORS.text,
        textAlign: 'left',
        flex: 1,
        paddingVertical: 10,
        fontWeight: '600',
        marginLeft: 10,
    },
    saveBtn: {
        borderRadius: 16,
        height: 56,
        backgroundColor: '#10B981',
        shadowColor: "#10B981",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    footer: {
        paddingHorizontal: SPACING.lg,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 10 : 20,
        backgroundColor: COLORS.card,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    modalOverlayBottom: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalOverlayCenter: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 20,
    },
    calendarContainer: {
        backgroundColor: COLORS.card,
        borderRadius: 24,
        padding: 20,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10,
    },
    calendarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    calendarNavBtn: {
        padding: 8,
        backgroundColor: COLORS.background,
        borderRadius: 12,
    },
    calendarMonthYear: {
        fontSize: 18,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    daysOfWeekContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    dayOfWeekText: {
        width: 40,
        textAlign: 'center',
        fontSize: 12,
        fontWeight: 'bold',
        color: COLORS.textMuted,
    },
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    dayCell: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
        borderRadius: 20,
    },
    selectedDayCell: {
        backgroundColor: '#10B981',
    },
    todayDayCell: {
        backgroundColor: '#F0FFF4',
        borderWidth: 1,
        borderColor: '#10B981',
    },
    dayText: {
        fontSize: 14,
        color: COLORS.text,
        fontWeight: '500',
    },
    selectedDayText: {
        color: 'white',
        fontWeight: 'bold',
    },
    todayDayText: {
        color: '#10B981',
        fontWeight: 'bold',
    },
    futureDayCell: {
        opacity: 0.3,
    },
    futureDayText: {
        color: '#A0AEC0',
    },
    calendarFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 20,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
        paddingTop: 20,
    },
    calendarCancelBtn: {
        paddingVertical: 10,
        paddingHorizontal: 20,
        marginRight: 10,
    },
    calendarCancelText: {
        color: COLORS.textMuted,
        fontWeight: '600',
    },
    calendarSelectBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 12,
    },
    calendarSelectText: {
        color: 'white',
        fontWeight: 'bold',
    },
    successModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    successModalContent: {
        backgroundColor: COLORS.card,
        borderRadius: 24,
        padding: 30,
        width: '80%',
        alignItems: 'center',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10,
    },
    successIconContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: global.isDarkMode ? 'rgba(16,185,129,0.15)' : '#F0FFF4',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    successTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 10,
    },
    successMessage: {
        fontSize: 15,
        color: '#10B981',
        textAlign: 'center',
        fontWeight: '600',
    },
    successModalContent: {
        backgroundColor: 'white',
        borderRadius: 24,
        padding: 30,
        width: '80%',
        alignItems: 'center',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10,
    },
    successIconContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#F0FFF4',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    successTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1E232C',
        marginBottom: 10,
    },
    successMessage: {
        fontSize: 15,
        color: '#10B981',
        textAlign: 'center',
        fontWeight: '600',
    },
    categoryContainer: {
        backgroundColor: COLORS.card,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        padding: 24,
        maxHeight: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: COLORS.text,
    },
    modalCloseBtn: {
        padding: 8,
        backgroundColor: COLORS.background,
        borderRadius: 12,
    },
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    categoryItem: {
        width: (width - 80) / 3,
        alignItems: 'center',
        marginBottom: 24,
        padding: 12,
        borderRadius: 16,
    },
    selectedCategoryItem: {
        backgroundColor: global.isDarkMode ? 'rgba(16,185,129,0.15)' : '#F0FFF4',
        borderWidth: 1,
        borderColor: '#10B981',
    },
    categoryIconContainer: {
        width: 56,
        height: 56,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    categoryItemText: {
        fontSize: 12,
        fontWeight: '600',
        color: COLORS.text,
        textAlign: 'center',
    },
    aiHelperContainer: {
        backgroundColor: global.isDarkMode ? 'rgba(42,187,140,0.1)' : '#E6F8F0',
        borderRadius: 16,
        padding: 16,
        marginTop: 20,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: global.isDarkMode ? 'rgba(42,187,140,0.2)' : '#C2EFEB',
    },
    aiHelperHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    aiHelperTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#2ABB8C',
    },
    aiHelperInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    aiHelperInputWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        backgroundColor: COLORS.card,
        borderRadius: 10,
        paddingHorizontal: 12,
        marginRight: 8,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    aiHelperInputInner: {
        flex: 1,
        fontSize: 13,
        color: COLORS.text,
        paddingVertical: 0,
    },
    micBtn: {
        padding: 4,
    },
    voiceErrorText: {
        fontSize: 11,
        color: '#EF4444',
        marginTop: 6,
        fontWeight: '600',
    },
    aiHelperBtn: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#2ABB8C',
        justifyContent: 'center',
        alignItems: 'center',
    },
    aiHelperBtnDisabled: {
        backgroundColor: '#B2DFDB',
    },
});

const SuccessModal = ({ visible, onClose }) => {
    const styles = getStyles();
    return (
        <Modal visible={visible} transparent animationType="fade">
            <View style={styles.successModalOverlay}>
                <View style={styles.successModalContent}>
                    <View style={styles.successIconContainer}>
                        <Feather name="check-circle" size={48} color="#10B981" />
                    </View>
                    <Text style={styles.successTitle}>Success!</Text>
                    <Text style={styles.successMessage}>Transaction has been saved successfully.</Text>
                </View>
            </View>
        </Modal>
    );
};

export default AddTransactionScreen;
