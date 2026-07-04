import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, DeviceEventEmitter, Dimensions, TextInput, PermissionsAndroid, Platform, ActivityIndicator, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import * as SecureStore from 'expo-secure-store';

// 📋 Safe Dynamic Clipboard Fallback Resolver
// Modern React Native (0.70+) completely removed 'Clipboard' from the core 'react-native' package.
// We dynamically resolve it, try expo-clipboard as fallback, and provide a dummy mock to prevent crashes.
let Clipboard;
try {
    Clipboard = require('react-native').Clipboard;
} catch (e) { }

if (!Clipboard) {
    try {
        Clipboard = require('expo-clipboard');
    } catch (e) { }
}

if (!Clipboard) {
    Clipboard = {
        getString: async () => '',
        setString: async () => { },
    };
}

let SmsAndroid;
try {
    const _smsAndroid = require('react-native-get-sms-android');
    // Handle both CommonJS (module.exports) and ESM (.default) exports
    const candidate = _smsAndroid?.default ?? _smsAndroid;
    SmsAndroid = (candidate && typeof candidate.list === 'function') ? candidate : null;
} catch (e) {
    SmsAndroid = null;
}

let SmsListener;
try {
    const _smsListener = require('react-native-sms-listener');
    // Handle both CommonJS (module.exports) and ESM (.default) exports
    const candidate = _smsListener?.default ?? _smsListener;
    SmsListener = (candidate && typeof candidate.addListener === 'function') ? candidate : null;
} catch (e) {
    SmsListener = null;
}

const { width } = Dimensions.get('window');

const COLORS = {
    primary: '#2ABB8C',
    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; },
    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; },
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; },
    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
};

// 📋 Predefined category and wallet options for dropdown menus
const CATEGORY_OPTIONS = [
    "Food & Dining",
    "Groceries",
    "Housing/Rent",
    "Transportation",
    "Fuel",
    "Income",
    "Entertainment",
    "Bills & Utilities",
    "Shopping",
    "Healthcare",
    "Education",
    "Other"
];

const ACCOUNT_OPTIONS = [
    "Checking Account",
    "Savings Account",
    "Credit Card",
    "Other"
];

// 🌟 Universal Indian Banks SMS Regex Parsing Engine
export const parseSmsText = (text) => {
    if (!text) return null;

    const lowerText = text.toLowerCase();

    // 1. Detect Bank Source
    let bank = 'OTHER BANK';
    if (lowerText.includes('icici')) bank = 'ICICI BANK';
    else if (lowerText.includes('hdfc')) bank = 'HDFC BANK';
    else if (lowerText.includes('sbi')) bank = 'SBI BANK';
    else if (lowerText.includes('paytm')) bank = 'PAYTM WALLET';
    else if (lowerText.includes('axis')) bank = 'AXIS BANK';
    else if (lowerText.includes('gpay') || lowerText.includes('googlepay')) bank = 'GPAY';
    else if (lowerText.includes('phonepe') || lowerText.includes('ppaye')) bank = 'PHONEPE';

    // 2. Parse Amount (Supports ₹, Rs, INR, Rs., with proper float conversions)
    const amtRegex = /(?:inr|rs\.?|₹|inr\.)\s*([\d,]+(?:\.\d{1,2})?)/i;
    const matchAmt = text.match(amtRegex);
    let amount = 0;
    if (matchAmt && matchAmt[1]) {
        amount = parseFloat(matchAmt[1].replace(/,/g, ''));
    } else {
        const fallbackRegex = /\b([\d,]+\.\d{2})\b/;
        const fallbackMatch = text.match(fallbackRegex);
        if (fallbackMatch && fallbackMatch[1]) {
            amount = parseFloat(fallbackMatch[1].replace(/,/g, ''));
        }
    }

    // 3. Detect Outflow/Inflow Type
    let type = 'expense';
    if (
        lowerText.includes('credit') ||
        lowerText.includes('received') ||
        lowerText.includes('deposited') ||
        lowerText.includes('added') ||
        lowerText.includes('refund') ||
        lowerText.includes('salaried')
    ) {
        type = 'income';
    }

    // 4. Mapped Account Source
    let account = 'Checking Account';
    if (bank === 'HDFC BANK' || bank === 'SBI BANK' || bank === 'AXIS BANK') {
        account = 'Savings Account';
    } else if (bank === 'PAYTM WALLET') {
        account = 'Other';
    } else if (lowerText.includes('credit card') || lowerText.includes('card xx')) {
        account = 'Credit Card';
    }

    // 5. Intelligent Merchant Name Extraction
    let title = 'Imported Transaction';
    const merchantRegexes = [
        /(?:at|to|spent on)\s+([A-Za-z0-9\s#\-]+?)\s+(?:on|via|ref|using)/i,
        /paid\s+to\s+([A-Za-z0-9\s#\-]+?)\s+via/i,
        /sent\s+to\s+([A-Za-z0-9\s#\-]+?)\s+from/i,
        /credited\s+by\s+([A-Za-z0-9\s#\-]+?)\s+on/i,
        /at\s+([A-Za-z0-9\s#\-]+?)\./i
    ];

    for (const regex of merchantRegexes) {
        const match = text.match(regex);
        if (match && match[1] && match[1].trim().length > 1) {
            title = match[1].trim();
            break;
        }
    }

    if (title.length > 25) {
        title = title.substring(0, 22) + '...';
    }

    // 6. Dynamic Smart Category Classification
    let category = 'Other';
    if (type === 'income') {
        category = 'Income';
    } else {
        const catKeywords = {
            'Groceries': ['bazaar', 'mart', 'supermarket', 'grocer', 'spencer', 'reliance fresh', 'bigbasket', 'blinkit', 'instamart', 'vegetable', 'fruit'],
            'Food & Dining': ['chai', 'hotel', 'restaurant', 'cafe', 'swiggy', 'zomato', 'starbucks', 'pizza', 'burger', 'eats', 'canteen'],
            'Transportation': ['uber', 'ola', 'rapido', 'metro', 'cab', 'taxi', 'rail', 'irctc', 'train'],
            'Fuel': ['hpcl', 'bpcl', 'iocl', 'shell', 'petrol', 'diesel', 'fuel', 'cng'],
            'Bills & Utilities': ['electricity', 'water', 'recharge', 'jio', 'airtel', 'vi', 'bill', 'bescom', 'insurance', 'broadband'],
            'Entertainment': ['netflix', 'prime', 'spotify', 'cinema', 'pvr', 'bookmyshow', 'hotstar', 'ticket'],
            'Shopping': ['amazon', 'flipkart', 'myntra', 'nykaa', 'ajio', 'mall', 'clothing', 'fashion', 'retail']
        };

        for (const [cat, keywords] of Object.entries(catKeywords)) {
            if (keywords.some(k => lowerText.includes(k))) {
                category = cat;
                break;
            }
        }
    }

    return {
        bank,
        amount,
        type,
        account,
        category,
        title
    };
};

// Singleton storage of dynamic real alerts imported during session
let globalRealAlerts = [];

export const getGlobalSmsAlerts = () => globalRealAlerts;
export const setGlobalSmsAlerts = (newAlerts) => {
    globalRealAlerts = newAlerts;
    DeviceEventEmitter.emit('sms_alerts_changed', newAlerts);
};

const SmsInboxScreen = ({ navigation }) => {
    const { user } = useAuth();
    // ✅ Start with empty queue — only LIVE incoming messages will appear
    const [realAlertsList, setRealAlertsList] = useState([]);
    const [loading, setLoading] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editingNote, setEditingNote] = useState('');
    const [editingCategory, setEditingCategory] = useState('');
    const [editingAccount, setEditingAccount] = useState('');
    const [showCategorySelector, setShowCategorySelector] = useState(false);
    const [showAccountSelector, setShowAccountSelector] = useState(false);
    const [syncModalVisible, setSyncModalVisible] = useState(false);
    const [clearModalVisible, setClearModalVisible] = useState(false);
    const [liveDetectModalVisible, setLiveDetectModalVisible] = useState(false);
    const [liveDetectDetails, setLiveDetectDetails] = useState({ title: '', body: '' });

    const triggerLiveDetect = (title, body) => {
        setLiveDetectDetails({ title, body });
        setLiveDetectModalVisible(true);
    };

    // Prompt the user to sync new messages
    const promptSync = () => {
        setSyncModalVisible(true);
    };

    // ✅ On mount: load existing cache first, and ask if they want to sync new messages
    useEffect(() => {
        const cached = getGlobalSmsAlerts();

        if (cached && cached.length > 0) {
            setRealAlertsList(cached);
        }

        const timer = setTimeout(() => {
            setSyncModalVisible(true);
        }, 300);

        return () => clearTimeout(timer);
    }, []);

    // 💾 Incremental SMS sync — only fetches messages AFTER the last sync timestamp
    const LAST_SYNC_KEY = 'sms_last_sync_ts';

    const readSmsInbox = async () => {
        if (Platform.OS !== 'android') return;

        setLoading(true);
        try {
            const granted = await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.READ_SMS,
                {
                    title: 'Paisa Tracker — SMS Access',
                    message: 'Allow Paisa Tracker to read your bank SMS alerts so transactions appear automatically.',
                    buttonPositive: 'Allow',
                    buttonNegative: 'Deny',
                }
            );

            if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
                setLoading(false);
                return;
            }

            if (!SmsAndroid) { setLoading(false); return; }

            // Load last sync timestamp from secure storage
            const savedTs = await SecureStore.getItemAsync(LAST_SYNC_KEY);
            // First ever sync → go back 1 week; subsequent syncs → only after last sync time
            const fromTimestamp = savedTs ? parseInt(savedTs, 10) : Date.now() - (7 * 24 * 60 * 60 * 1000);

            const syncStartedAt = Date.now(); // record BEFORE fetching so no gap

            const filter = {
                box: 'inbox',
                maxCount: 200,
                minDate: fromTimestamp,
            };

            SmsAndroid.list(
                JSON.stringify(filter),
                () => { setLoading(false); },
                async (count, smsList) => {
                    const arr = JSON.parse(smsList);
                    const parsedList = [];
                    arr.forEach(sms => {
                        const parsed = parseSmsText(sms.body);
                        if (parsed && parsed.amount > 0) {
                            parsedList.push({
                                id: `sms-${sms._id}`,
                                bank: parsed.bank,
                                text: sms.body,
                                parsed,
                                time: new Date(Number(sms.date)).toLocaleString('en-IN', {
                                    day: '2-digit', month: 'short',
                                    hour: '2-digit', minute: '2-digit'
                                }),
                                imported: false,
                            });
                        }
                    });

                    // 💾 Persist the sync timestamp so next sync starts from here
                    await SecureStore.setItemAsync(LAST_SYNC_KEY, String(syncStartedAt));

                    // Merge and prevent duplicates
                    setRealAlertsList(prev => {
                        const merged = [...parsedList];
                        prev.forEach(item => {
                            if (!merged.some(m => m.id === item.id || m.text === item.text)) {
                                merged.push(item);
                            }
                        });
                        setGlobalSmsAlerts(merged);
                        return merged;
                    });
                    setLoading(false);
                }
            );
        } catch (err) {
            console.log('SMS read error:', err.message);
            setLoading(false);
        }
    };

    // Refresh button calls the same incremental sync, but prompts first
    const fetchNativeSMSInbox = () => promptSync();

    // 🔔 Live incoming OS SMS Broadcast Listener (native link)
    useEffect(() => {
        if (SmsListener) {
            const subscription = SmsListener.addListener(message => {
                const parsed = parseSmsText(message.body);
                if (parsed && parsed.amount > 0) {
                    const newLiveAlert = {
                        id: `live-native-${Date.now()}`,
                        bank: parsed.bank,
                        text: message.body,
                        parsed: parsed,
                        time: 'Just received',
                        imported: false
                    };
                    setRealAlertsList(prev => {
                        const updated = [newLiveAlert, ...prev];
                        setGlobalSmsAlerts(updated);
                        return updated;
                    });
                    triggerLiveDetect(
                        "🔔 Real-Time Alert Caught!",
                        `Auto-parsed raw SMS from ${parsed.bank} for ₹${parsed.amount.toLocaleString('en-IN')}.\n\nIt has been automatically appended to your inbox below!`
                    );
                }
            });
            return () => {
                subscription.remove();
            };
        }
    }, []);

    // 📋 Real-Time Clipboard Notification Sniffer Poller (every 2s)
    useEffect(() => {
        let lastCheckedText = '';
        const interval = setInterval(async () => {
            try {
                const text = await Clipboard.getString();
                if (text && text.trim().length > 15 && text !== lastCheckedText) {
                    lastCheckedText = text;
                    const parsed = parseSmsText(text);
                    if (parsed && parsed.amount > 0) {
                        // Check if it's already in our alerts list to avoid duplicate rendering
                        const exists = realAlertsList.some(alert => alert.text === text);
                        if (!exists) {
                            const newLiveAlert = {
                                id: `live-clip-${Date.now()}`,
                                bank: parsed.bank,
                                text: text,
                                parsed: parsed,
                                time: 'Just copied live',
                                imported: false
                            };
                            setRealAlertsList(prev => {
                                const updated = [newLiveAlert, ...prev];
                                setGlobalSmsAlerts(updated);
                                return updated;
                            });
                            triggerLiveDetect(
                                "🔔 Live SMS Detected in Clipboard!",
                                `Auto-parsed transaction from ${parsed.bank} for ₹${parsed.amount.toLocaleString('en-IN')}.\n\nIt has been automatically added to your inbox ledger list below!`
                            );
                        }
                    }
                }
            } catch (err) {
                // Fail silently to safeguard user workflow
            }
        }, 2000);

        return () => clearInterval(interval);
    }, [realAlertsList]);

    // 🔔 Live incoming Notification Listener subscription (internal dispatch)
    useEffect(() => {
        const subscription = DeviceEventEmitter.addListener('new_live_sms_received', (newLiveAlert) => {
            const freshAlert = { ...newLiveAlert, imported: false };
            setRealAlertsList(prev => {
                const updated = [freshAlert, ...prev];
                setGlobalSmsAlerts(updated);
                return updated;
            });

            triggerLiveDetect(
                "🔔 Live SMS Notification Detected!",
                `Auto-parsed a new transactional alert from ${newLiveAlert.bank} for ₹${newLiveAlert.parsed.amount.toLocaleString('en-IN')}.\n\nIt has been automatically appended to your parsed message ledger below!`
            );
        });
        return () => {
            subscription.remove();
        };
    }, []);

    const simulateLiveNotification = () => {
        const samples = [
            {
                bank: 'HDFC BANK',
                text: 'Dear Customer, your HDFC Account XX883 debited for Rs 1,450.00 on 31-May-26 at Amazon India. Ref: 981240.',
                parsed: { title: 'Amazon India', amount: 1450, type: 'expense', category: 'Shopping', account: 'Savings Account' }
            },
            {
                bank: 'PAYTM WALLET',
                text: 'Rs. 350.00 added to Paytm Wallet from Bank A/c XX902 on 31-May-26. Info: Refund.',
                parsed: { title: 'Paytm Refund', amount: 350, type: 'income', category: 'Income', account: 'Other' }
            },
            {
                bank: 'SBI BANK',
                text: 'SBI alert: A/c XX721 debited for ₹2,400.00 on 31-May-26 at Shell Petrol Pump. Fuel charge.',
                parsed: { title: 'Shell Petrol Pump', amount: 2400, type: 'expense', category: 'Fuel', account: 'Savings Account' }
            }
        ];

        const chosen = samples[Math.floor(Math.random() * samples.length)];

        DeviceEventEmitter.emit('new_live_sms_received', {
            id: `live-sim-${Date.now()}`,
            bank: chosen.bank,
            text: chosen.text,
            parsed: chosen.parsed,
            time: 'Just received live'
        });
    };

    const handleApproveSingleSms = async (item, customNote, customCategory, customAccount) => {
        if (item.imported) return;
        try {
            const userId = String(user);
            const amountVal = parseFloat(item.parsed.amount);
            const finalAmount = item.parsed.type === 'expense' ? -Math.abs(amountVal) : Math.abs(amountVal);

            const payload = {
                user_id: userId,
                description: customNote || item.parsed.title,
                amount: finalAmount,
                category: customCategory || item.parsed.category || 'Other',
                account: customAccount || item.parsed.account || 'Checking Account',
                date: new Date().toISOString().split('T')[0]
            };
            const res = await api.post('/api/transactions', payload);
            if (res.data.success || res.status === 200 || res.status === 201) {
                // Toggle imported status of this specific card
                const updatedList = realAlertsList.map(alert =>
                    alert.id === item.id ? { ...alert, imported: true } : alert
                );
                setRealAlertsList(updatedList);
                setGlobalSmsAlerts(updatedList);
                setEditingId(null);

                Alert.alert(
                    "🎉 Saved Successfully!",
                    `"${payload.description}" (₹${item.parsed.amount}) has been saved to your wallets database!`,
                    [{ text: "Excellent!", style: "default" }]
                );
                DeviceEventEmitter.emit('refresh_transactions');
            }
        } catch (error) {
            console.error('[SMS Save Error]:', error.message);
            Alert.alert("Error", "Could not save transaction to wallet.");
        }
    };

    const handleClearRealAlert = (id) => {
        const updatedList = realAlertsList.filter(item => item.id !== id);
        setRealAlertsList(updatedList);
        setGlobalSmsAlerts(updatedList);
    };

    const handleClearAllAlerts = () => {
        setClearModalVisible(true);
    };

    return (
        <View style={styles.container}>
            {/* Header */}
            <SafeAreaView edges={['top']} style={{ backgroundColor: '#FFFFFF' }}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={22} color="#1E232C" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>SMS Smart Inbox</Text>
                    <View style={styles.badgeContainer}>
                        <Text style={styles.badgeText}>{realAlertsList.length} Active</Text>
                    </View>
                </View>
            </SafeAreaView>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.list}
                keyboardShouldPersistTaps="handled"
            >
                {/* Live Bank SMS Inbox */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, marginTop: 6, paddingHorizontal: 4 }}>
                    <Text style={[styles.sectionTitle, { marginBottom: 0, marginTop: 0, paddingLeft: 0 }]}>
                        📬 Bank SMS Inbox {realAlertsList.length > 0 ? `(${realAlertsList.length})` : ''}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {realAlertsList.length > 0 && (
                            <TouchableOpacity
                                style={[styles.syncLedgerBtn, { backgroundColor: '#FFF5F5', borderColor: '#FED7D7', marginRight: 8 }]}
                                onPress={handleClearAllAlerts}
                                activeOpacity={0.7}
                            >
                                <Feather name="trash-2" size={12} color="#E53E3E" />
                                <Text style={[styles.syncLedgerBtnText, { color: '#E53E3E' }]}>Clear All</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={styles.syncLedgerBtn}
                            onPress={fetchNativeSMSInbox}
                            activeOpacity={0.7}
                        >
                            <Feather name="refresh-cw" size={12} color="#2ABB8C" />
                            <Text style={styles.syncLedgerBtnText}>Refresh</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {loading ? (
                    <View style={styles.emptyCard}>
                        <ActivityIndicator size="large" color="#2ABB8C" style={{ marginBottom: 12 }} />
                        <Text style={styles.emptyCardTitle}>Reading your SMS…</Text>
                        <Text style={styles.emptyCardSubtitle}>Scanning your inbox for bank transaction alerts.</Text>
                    </View>
                ) : realAlertsList.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.successIconBg}>
                            <Feather name="inbox" size={24} color="#FFFFFF" />
                        </View>
                        <Text style={styles.emptyCardTitle}>No Bank SMS Found</Text>
                        <Text style={styles.emptyCardSubtitle}>
                            No transaction SMS from the last 30 days were detected.{'\n'}
                            Make sure you granted SMS permission and have bank alerts in your inbox.
                        </Text>
                    </View>
                ) : (

                    realAlertsList.map(item => (
                        <View key={item.id} style={styles.card}>
                            <View style={styles.cardHeader}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <View style={styles.bankTag}>
                                        <Text style={styles.bankTagText}>{item.bank}</Text>
                                    </View>
                                    <Text style={styles.timeHighlightText}>{item.time}</Text>
                                </View>
                                <Text style={[styles.amountText, { color: item.parsed.type === 'expense' ? '#F43F5E' : '#10B981' }]}>
                                    {item.parsed.type === 'expense' ? '-' : '+'}₹{item.parsed.amount.toLocaleString('en-IN')}
                                </Text>
                            </View>

                            <Text style={styles.smsBody}>{item.text}</Text>

                            <View style={styles.detailsRow}>
                                <View style={styles.chip}>
                                    <Feather name="tag" size={11} color="#64748B" />
                                    <Text style={styles.chipText}>{item.parsed.category}</Text>
                                </View>
                                <View style={styles.chip}>
                                    <Feather name="credit-card" size={11} color="#64748B" />
                                    <Text style={styles.chipText}>{item.parsed.account}</Text>
                                </View>
                            </View>

                            {editingId === item.id ? (
                                <View style={styles.inlineEditContainer}>
                                    <Text style={styles.inlineEditLabel}>Edit Note / Description:</Text>
                                    <TextInput
                                        style={styles.inlineEditInput}
                                        value={editingNote}
                                        onChangeText={setEditingNote}
                                        placeholder="Enter payee/description note..."
                                        placeholderTextColor="#94A3B8"
                                        autoFocus
                                    />

                                    <Text style={styles.inlineEditLabel}>Category:</Text>
                                    <TouchableOpacity
                                        style={styles.dropdownSelector}
                                        onPress={() => {
                                            setShowCategorySelector(!showCategorySelector);
                                            setShowAccountSelector(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={styles.dropdownSelectorText}>
                                            {editingCategory || "Select Category..."}
                                        </Text>
                                        <Feather name={showCategorySelector ? "chevron-up" : "chevron-down"} size={16} color="#64748B" />
                                    </TouchableOpacity>

                                    {showCategorySelector && (
                                        <View style={styles.dropdownListContainer}>
                                            {CATEGORY_OPTIONS.map((cat) => (
                                                <TouchableOpacity
                                                    key={cat}
                                                    style={[
                                                        styles.dropdownItem,
                                                        editingCategory === cat && styles.dropdownItemActive
                                                    ]}
                                                    onPress={() => {
                                                        setEditingCategory(cat);
                                                        setShowCategorySelector(false);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={[
                                                        styles.dropdownItemText,
                                                        editingCategory === cat && styles.dropdownItemTextActive
                                                    ]}>
                                                        {cat}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    )}

                                    <Text style={styles.inlineEditLabel}>Account / Wallet:</Text>
                                    <TouchableOpacity
                                        style={styles.dropdownSelector}
                                        onPress={() => {
                                            setShowAccountSelector(!showAccountSelector);
                                            setShowCategorySelector(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={styles.dropdownSelectorText}>
                                            {editingAccount || "Select Account..."}
                                        </Text>
                                        <Feather name={showAccountSelector ? "chevron-up" : "chevron-down"} size={16} color="#64748B" />
                                    </TouchableOpacity>

                                    {showAccountSelector && (
                                        <View style={styles.dropdownListContainer}>
                                            {ACCOUNT_OPTIONS.map((acc) => (
                                                <TouchableOpacity
                                                    key={acc}
                                                    style={[
                                                        styles.dropdownItem,
                                                        editingAccount === acc && styles.dropdownItemActive
                                                    ]}
                                                    onPress={() => {
                                                        setEditingAccount(acc);
                                                        setShowAccountSelector(false);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <Text style={[
                                                        styles.dropdownItemText,
                                                        editingAccount === acc && styles.dropdownItemTextActive
                                                    ]}>
                                                        {acc}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    )}

                                    <View style={styles.inlineEditActions}>
                                        <TouchableOpacity
                                            style={styles.inlineCancelBtn}
                                            onPress={() => setEditingId(null)}
                                            activeOpacity={0.7}
                                        >
                                            <Feather name="x-circle" size={14} color="#64748B" />
                                            <Text style={styles.inlineCancelText}>Cancel</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.inlineConfirmBtn}
                                            onPress={() => handleApproveSingleSms(item, editingNote, editingCategory, editingAccount)}
                                            activeOpacity={0.7}
                                        >
                                            <Feather name="check-circle" size={14} color="#FFFFFF" />
                                            <Text style={styles.inlineConfirmText}>Confirm & Add</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : (
                                <View style={styles.actionsRow}>
                                    <TouchableOpacity
                                        style={styles.dismissBtn}
                                        onPress={() => handleClearRealAlert(item.id)}
                                        activeOpacity={0.7}
                                    >
                                        <Feather name="x-circle" size={14} color="#64748B" />
                                        <Text style={styles.dismissBtnText}>Dismiss</Text>
                                    </TouchableOpacity>
                                    {item.imported ? (
                                        <View style={styles.importedBadge}>
                                            <Feather name="check-circle" size={12} color="#2ABB8C" />
                                            <Text style={styles.importedBadgeText}>IMPORTED</Text>
                                        </View>
                                    ) : (
                                        <TouchableOpacity
                                            style={styles.saveAlertBtn}
                                            onPress={() => {
                                                setEditingId(item.id);
                                                setEditingNote(item.parsed.title);
                                                setEditingCategory(item.parsed.category);
                                                setEditingAccount(item.parsed.account);
                                                setShowCategorySelector(false);
                                                setShowAccountSelector(false);
                                            }}
                                            activeOpacity={0.7}
                                        >
                                            <Feather name="plus-circle" size={14} color="#FFFFFF" />
                                            <Text style={styles.saveAlertBtnText}>Add to Wallet</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}
                        </View>
                    ))
                )}
            </ScrollView>

            {/* Sync Confirmation Modal */}
            <Modal
                visible={syncModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setSyncModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalIconBg}>
                            <Feather name="alert-triangle" size={26} color="#D97706" />
                        </View>
                        <Text style={styles.modalTitle}>Sync Messages?</Text>
                        <Text style={styles.modalText}>
                            Please make sure to import or process any old messages first. Older un-imported messages from the previous period will be lost in this sync cycle.
                        </Text>
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setSyncModalVisible(false)}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.modalConfirmBtn}
                                onPress={() => {
                                    setSyncModalVisible(false);
                                    readSmsInbox();
                                }}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.modalConfirmText}>Sync Now</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Clear All Confirmation Modal */}
            <Modal
                visible={clearModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setClearModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={[styles.modalIconBg, { backgroundColor: '#FEE2E2' }]}>
                            <Feather name="trash-2" size={26} color="#EF4444" />
                        </View>
                        <Text style={styles.modalTitle}>Clear Smart Inbox?</Text>
                        <Text style={styles.modalText}>
                            Are you sure you want to dismiss all scanned transactions from your inbox list? This won't delete saved transactions from your wallet database.
                        </Text>
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setClearModalVisible(false)}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalConfirmBtn, { backgroundColor: '#EF4444' }]}
                                onPress={() => {
                                    setClearModalVisible(false);
                                    setRealAlertsList([]);
                                    setGlobalSmsAlerts([]);
                                }}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.modalConfirmText}>Clear All</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Live SMS Detected Modal */}
            <Modal
                visible={liveDetectModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setLiveDetectModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={[styles.modalIconBg, { backgroundColor: '#E6F8F0' }]}>
                            <Feather name="bell" size={26} color="#2ABB8C" />
                        </View>
                        <Text style={styles.modalTitle}>{liveDetectDetails.title}</Text>
                        <Text style={styles.modalText}>{liveDetectDetails.body}</Text>
                        <TouchableOpacity
                            style={[styles.modalConfirmBtn, { width: '100%', marginTop: 8 }]}
                            onPress={() => setLiveDetectModalVisible(false)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.modalConfirmText}>Awesome!</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderRadius: 28,
        padding: 24,
        width: '100%',
        maxWidth: 340,
        alignItems: 'center',
        elevation: 10,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
    },
    modalIconBg: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1E232C',
        marginBottom: 10,
        textAlign: 'center',
    },
    modalText: {
        fontSize: 13,
        color: '#64748B',
        lineHeight: 20,
        textAlign: 'center',
        marginBottom: 24,
        fontWeight: '500',
    },
    modalActions: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
    },
    modalCancelBtn: {
        flex: 1,
        height: 46,
        borderRadius: 14,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCancelText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#64748B',
    },
    modalConfirmBtn: {
        flex: 1,
        height: 46,
        borderRadius: 14,
        backgroundColor: '#2ABB8C',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalConfirmText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 16,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#1E232C',
    },
    badgeContainer: {
        backgroundColor: '#E6F8F0',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        marginLeft: 10,
    },
    badgeText: {
        fontSize: 10,
        color: '#2ABB8C',
        fontWeight: '800',
    },
    list: {
        padding: 20,
        paddingBottom: 40,
    },

    sectionTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#0F172A',
        marginBottom: 12,
        marginTop: 6,
        paddingLeft: 4,
    },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E8ECF4',
    },
    successIconBg: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#8391A1',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 14,
    },
    emptyCardTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1E293B',
        marginBottom: 4,
    },
    emptyCardSubtitle: {
        fontSize: 11.5,
        color: '#8391A1',
        fontWeight: '500',
        textAlign: 'center',
        lineHeight: 16,
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#E8ECF4',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.02,
        shadowRadius: 10,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    bankTag: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    bankTagText: {
        fontSize: 9,
        fontWeight: '850',
        color: '#475569',
    },
    timeHighlightText: {
        fontSize: 11,
        color: '#2ABB8C',
        fontWeight: '800',
    },
    amountText: {
        fontSize: 15,
        fontWeight: '800',
    },
    smsBody: {
        fontSize: 12,
        color: '#475569',
        lineHeight: 18,
        marginBottom: 12,
    },
    detailsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
        gap: 4,
    },
    chipText: {
        fontSize: 10.5,
        color: '#475569',
        fontWeight: '600',
    },
    actionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    dismissBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F1F5F9',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        gap: 6,
    },
    dismissBtnText: {
        fontSize: 11,
        color: '#64748B',
        fontWeight: '700',
    },
    importedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    importedBadgeText: {
        fontSize: 11,
        color: '#2ABB8C',
        fontWeight: '900',
        letterSpacing: 0.5,
    },

    simBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EBF8FF',
        borderWidth: 1,
        borderColor: '#BEE3F8',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        gap: 4,
    },
    simBtnText: {
        fontSize: 9,
        color: '#2B6CB0',
        fontWeight: '800',
    },
    saveAlertBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2ABB8C',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        gap: 6,
    },
    saveAlertBtnText: {
        fontSize: 11,
        color: '#FFFFFF',
        fontWeight: '800',
    },
    syncLedgerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#E6F8F0',
        borderWidth: 1,
        borderColor: '#C6F6D5',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        gap: 4,
    },
    syncLedgerBtnText: {
        fontSize: 10,
        color: '#2ABB8C',
        fontWeight: '800',
    },
    inlineEditContainer: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    inlineEditLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: COLORS.textMuted,
        marginBottom: 6,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    inlineEditInput: {
        backgroundColor: COLORS.background,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 13,
        color: COLORS.text,
        fontWeight: '600',
        marginBottom: 12,
    },
    inlineEditActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
    },
    inlineCancelBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.border,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        gap: 6,
    },
    inlineCancelText: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '700',
    },
    inlineConfirmBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2ABB8C',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        gap: 6,
    },
    inlineConfirmText: {
        fontSize: 11,
        color: '#FFFFFF',
        fontWeight: '800',
    },
    dropdownSelector: {
        backgroundColor: COLORS.background,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    dropdownSelectorText: {
        fontSize: 13,
        color: COLORS.text,
        fontWeight: '600',
    },
    dropdownListContainer: {
        backgroundColor: COLORS.background,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 12,
        padding: 8,
        marginBottom: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    dropdownItem: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
        minWidth: '30%',
        alignItems: 'center',
        flexGrow: 1,
    },
    dropdownItemActive: {
        backgroundColor: global.isDarkMode ? 'rgba(42,187,140,0.15)' : '#E6F8F0',
        borderColor: '#2ABB8C',
    },
    dropdownItemText: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '600',
    },
    dropdownItemTextActive: {
        color: '#2ABB8C',
        fontWeight: '700',
    },
});

export default SmsInboxScreen;
