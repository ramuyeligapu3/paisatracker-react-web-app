import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, Alert, DeviceEventEmitter, Dimensions, TextInput, Clipboard } from 'react-native';
import { Feather, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const COLORS = {
    primary: '#2ABB8C',
    background: '#F7F6F2', // Warm Eggshell
    text: '#1E232C',
    textMuted: '#8391A1',
    border: '#E8ECF4',
};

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
    const [realAlertsList, setRealAlertsList] = useState(getGlobalSmsAlerts());
    
    // Paste and Parse Box State
    const [rawText, setRawText] = useState('');
    const [parsedDraft, setParsedDraft] = useState(null);

    // 📋 Auto-Clipboard Sniffer on Mount
    useEffect(() => {
        const detectClipboardSMS = async () => {
            try {
                const text = await Clipboard.getString();
                if (text && text.trim().length > 15) {
                    const parsed = parseSmsText(text);
                    if (parsed && parsed.amount > 0) {
                        setRawText(text);
                        setParsedDraft(parsed);
                        Alert.alert(
                            "📋 Raw SMS Detected in Clipboard!",
                            `We found a valid transaction alert from ${parsed.bank} for ₹${parsed.amount.toLocaleString('en-IN')}.\n\nWould you like to auto-populate and parse it?`,
                            [
                                { text: "Ignore", style: "cancel" },
                                { text: "Auto-Populate", style: "default" }
                            ]
                        );
                    }
                }
            } catch (err) {
                console.log('Clipboard Sniff Error:', err.message);
            }
        };

        detectClipboardSMS();
    }, []);

    const handleTextChange = (text) => {
        setRawText(text);
        if (text.trim().length > 12) {
            const parsed = parseSmsText(text);
            if (parsed && parsed.amount > 0) {
                setParsedDraft(parsed);
            } else {
                setParsedDraft(null);
            }
        } else {
            setParsedDraft(null);
        }
    };

    const handleApproveDraft = async () => {
        if (!parsedDraft || parsedDraft.amount <= 0) {
            Alert.alert("Error", "Could not find a valid transaction amount to import.");
            return;
        }
        try {
            const userId = String(user);
            const amountVal = parseFloat(parsedDraft.amount);
            const finalAmount = parsedDraft.type === 'expense' ? -Math.abs(amountVal) : Math.abs(amountVal);

            const payload = {
                user_id: userId,
                description: parsedDraft.title,
                amount: finalAmount,
                category: parsedDraft.category,
                account: parsedDraft.account,
                date: new Date().toISOString().split('T')[0]
            };
            const res = await api.post('/api/transactions', payload);
            if (res.data.success || res.status === 200 || res.status === 201) {
                // Add the newly parsed real transaction to historical feed list
                const newRealAlert = {
                    id: `real-${Date.now()}`,
                    bank: parsedDraft.bank,
                    text: rawText,
                    parsed: parsedDraft,
                    time: 'Just imported'
                };
                
                const updatedList = [newRealAlert, ...realAlertsList];
                setRealAlertsList(updatedList);
                setGlobalSmsAlerts(updatedList);

                // Clear input
                setRawText('');
                setParsedDraft(null);

                Alert.alert(
                    "🎉 Live Import Success",
                    `Successfully parsed & saved "${parsedDraft.title}" (₹${parsedDraft.amount}) directly into your wallets!`,
                    [{ text: "Great!", style: "default" }]
                );
                DeviceEventEmitter.emit('refresh_transactions');
            }
        } catch (error) {
            console.error('[Draft SMS Import Error]:', error.message);
            Alert.alert("Error", "Could not import parsed SMS transaction.");
        }
    };

    const handleClearRealAlert = (id) => {
        const updatedList = realAlertsList.filter(item => item.id !== id);
        setRealAlertsList(updatedList);
        setGlobalSmsAlerts(updatedList);
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={22} color="#1E232C" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>SMS Smart Inbox</Text>
                <View style={styles.badgeContainer}>
                    <Text style={styles.badgeText}>{realAlertsList.length} Active</Text>
                </View>
            </View>

            <ScrollView 
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.list}
                keyboardShouldPersistTaps="handled"
            >
                {/* 💡 Real-time RAW Clipboard Text Reader Workspace */}
                <View style={styles.parserWorkspace}>
                    <View style={styles.workspaceHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <MaterialCommunityIcons name="clipboard-text-play-outline" size={20} color="#2ABB8C" />
                            <Text style={styles.workspaceTitle}>AI Raw SMS Parser</Text>
                        </View>
                        <View style={styles.liveBadge}>
                            <Text style={styles.liveBadgeText}>LIVE PARSER</Text>
                        </View>
                    </View>
                    <Text style={styles.workspaceSubtext}>
                        Copy ANY real bank message/alert from your SMS app and paste it below. Our regex parser automatically extracts values in real time!
                    </Text>

                    <View style={styles.inputContainerRow}>
                        <TextInput
                            style={styles.rawInput}
                            placeholder="Paste or type raw bank SMS text here... (e.g. 'Rs. 500 debited from A/c XX123 at Starbucks')"
                            placeholderTextColor="#94A3B8"
                            multiline
                            numberOfLines={3}
                            value={rawText}
                            onChangeText={handleTextChange}
                        />
                        <TouchableOpacity 
                            style={styles.pasteIconBtn}
                            onPress={async () => {
                                try {
                                    const text = await Clipboard.getString();
                                    if (text && text.trim().length > 0) {
                                        handleTextChange(text);
                                    } else {
                                        Alert.alert("Clipboard Empty", "No copied text found in your device clipboard.");
                                    }
                                } catch (err) {
                                    Alert.alert("Access Denied", "Could not access clipboard.");
                                }
                            }}
                            activeOpacity={0.7}
                        >
                            <Feather name="clipboard" size={18} color="#2ABB8C" />
                            <Text style={styles.pasteIconBtnText}>Paste</Text>
                        </TouchableOpacity>
                    </View>

                    {parsedDraft && (
                        <View style={styles.draftCard}>
                            <View style={styles.draftHeader}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Feather name="cpu" size={14} color="#2ABB8C" />
                                    <Text style={styles.draftHeaderText}>AI Extract Success</Text>
                                </View>
                                <Text style={[styles.draftAmount, { color: parsedDraft.type === 'expense' ? '#F43F5E' : '#10B981' }]}>
                                    {parsedDraft.type === 'expense' ? '-' : '+'}₹{parsedDraft.amount.toLocaleString('en-IN')}
                                </Text>
                            </View>

                            <Text style={styles.draftTitleText} numberOfLines={1}>
                                <Text style={{ color: '#64748B', fontWeight: '500' }}>Payee: </Text>
                                {parsedDraft.title}
                            </Text>

                            <View style={styles.draftDetailsRow}>
                                <View style={styles.draftDetailChip}>
                                    <Text style={styles.draftChipLabel}>SOURCE:</Text>
                                    <Text style={styles.draftChipVal}>{parsedDraft.bank}</Text>
                                </View>
                                <View style={styles.draftDetailChip}>
                                    <Text style={styles.draftChipLabel}>CATEGORY:</Text>
                                    <Text style={styles.draftChipVal}>{parsedDraft.category}</Text>
                                </View>
                                <View style={styles.draftDetailChip}>
                                    <Text style={styles.draftChipLabel}>ACCOUNT:</Text>
                                    <Text style={styles.draftChipVal}>{parsedDraft.account}</Text>
                                </View>
                            </View>

                            <TouchableOpacity 
                                style={styles.importDraftBtn}
                                onPress={handleApproveDraft}
                                activeOpacity={0.7}
                            >
                                <Feather name="download-cloud" size={15} color="#FFFFFF" />
                                <Text style={styles.importDraftBtnText}>Import Live Transaction</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                {/* Simulated Bank Messages Section Header */}
                <Text style={styles.sectionTitle}>My Parsed Messages Ledger</Text>
                
                {realAlertsList.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.successIconBg}>
                            <Feather name="message-square" size={24} color="#FFFFFF" />
                        </View>
                        <Text style={styles.emptyCardTitle}>No Real Alerts Yet</Text>
                        <Text style={styles.emptyCardSubtitle}>Paste your real bank transaction notifications above to populate your live parsing ledger history!</Text>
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

                            <View style={styles.actionsRow}>
                                <TouchableOpacity 
                                    style={styles.dismissBtn}
                                    onPress={() => handleClearRealAlert(item.id)}
                                    activeOpacity={0.7}
                                >
                                    <Feather name="trash-2" size={14} color="#64748B" />
                                    <Text style={styles.dismissBtnText}>Remove History</Text>
                                </TouchableOpacity>
                                <View style={styles.importedBadge}>
                                    <Feather name="check-circle" size={12} color="#2ABB8C" />
                                    <Text style={styles.importedBadgeText}>IMPORTED</Text>
                                </View>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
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
    parserWorkspace: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 16,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#E8ECF4',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.02,
        shadowRadius: 10,
        elevation: 2,
    },
    workspaceHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    workspaceTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1E293B',
    },
    liveBadge: {
        backgroundColor: '#E6F8F0',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    liveBadgeText: {
        fontSize: 8,
        color: '#2ABB8C',
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    workspaceSubtext: {
        fontSize: 11.5,
        color: '#8391A1',
        lineHeight: 16,
        marginBottom: 14,
        fontWeight: '500',
    },
    draftCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 18,
        padding: 14,
        borderWidth: 1.5,
        borderColor: '#2ABB8C',
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
    },
    draftHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        paddingBottom: 6,
    },
    draftHeaderText: {
        fontSize: 10,
        fontWeight: '850',
        color: '#2ABB8C',
        letterSpacing: 0.5,
    },
    draftAmount: {
        fontSize: 16,
        fontWeight: '900',
    },
    draftTitleText: {
        fontSize: 13,
        fontWeight: '800',
        color: '#1E293B',
        marginBottom: 8,
    },
    draftDetailsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 12,
    },
    draftDetailChip: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 3,
        gap: 4,
    },
    draftChipLabel: {
        fontSize: 8,
        color: '#94A3B8',
        fontWeight: '800',
    },
    draftChipVal: {
        fontSize: 8.5,
        color: '#475569',
        fontWeight: '800',
    },
    importDraftBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2ABB8C',
        paddingVertical: 10,
        borderRadius: 12,
        gap: 6,
    },
    importDraftBtnText: {
        fontSize: 11.5,
        color: '#FFFFFF',
        fontWeight: '800',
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
    inputContainerRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 12,
        alignItems: 'center',
    },
    rawInput: {
        backgroundColor: '#F8FAFC',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 12,
        fontSize: 13,
        color: '#1E293B',
        fontWeight: '600',
        textAlignVertical: 'top',
        minHeight: 72,
        flex: 1,
    },
    pasteIconBtn: {
        width: 72,
        height: 72,
        backgroundColor: '#E6F8F0',
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#C6F6D5',
        gap: 4,
    },
    pasteIconBtnText: {
        fontSize: 10,
        color: '#2ABB8C',
        fontWeight: '800',
    }
});

export default SmsInboxScreen;
