import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    DeviceEventEmitter,
    Alert,
    SafeAreaView,
    ScrollView,
    Animated,
    Keyboard
} from 'react-native';
import { Feather, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

// Graceful import — null in Expo Go, real module in dev-build APK
let ExpoSpeechRecognitionModule = null;
try {
    ExpoSpeechRecognitionModule = require('expo-speech-recognition').ExpoSpeechRecognitionModule;
} catch (e) {
    console.warn('[Voice] expo-speech-recognition not available in this build.');
}

const QUICK_CHIPS = [
    { text: "Spending trends", icon: "trending-up", library: "Feather" },
    { text: "Save faster", icon: "piggy-bank", library: "MaterialCommunityIcons" },
    { text: "Budget tips", icon: "target", library: "Feather" },
    { text: "Top expenses", icon: "file-text", library: "Feather" },
    { text: "Insights", icon: "zap", library: "Feather" }
];

const getCategoryStyles = (category) => {
    const cat = category?.toLowerCase() || '';
    if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant') || cat.includes('coffee')) {
        return { bg: '#FEF3C7', fg: '#F59E0B', icon: 'food-fork-drink' };
    }
    if (cat.includes('grocer')) {
        return { bg: '#ECFCCB', fg: '#84CC16', icon: 'cart-outline' };
    }
    if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
        return { bg: '#DBEAFE', fg: '#3B82F6', icon: 'home-city-outline' };
    }
    if (cat.includes('transport') || cat.includes('car') || cat.includes('cab')) {
        return { bg: '#EDE9FE', fg: '#8B5CF6', icon: 'car-outline' };
    }
    if (cat.includes('fuel') || cat.includes('gas') || cat.includes('petrol')) {
        return { bg: '#FFE4E6', fg: '#F43F5E', icon: 'gas-station' };
    }
    if (cat.includes('travel')) {
        return { bg: '#FFEDD5', fg: '#F97316', icon: 'airplane' };
    }
    if (cat.includes('utilit') || cat.includes('bill') || cat.includes('electricity')) {
        return { bg: '#E0F2FE', fg: '#0284C7', icon: 'receipt' };
    }
    if (cat.includes('entertain') || cat.includes('movie') || cat.includes('netflix')) {
        return { bg: '#FCE7F3', fg: '#EC4899', icon: 'movie-outline' };
    }
    if (cat.includes('shop') || cat.includes('amazon') || cat.includes('clothes')) {
        return { bg: '#CCFBF1', fg: '#14B8A6', icon: 'shopping-outline' };
    }
    if (cat.includes('health') || cat.includes('medical') || cat.includes('medicine')) {
        return { bg: '#D1FAE5', fg: '#10B981', icon: 'hospital-box-outline' };
    }
    if (cat.includes('educat') || cat.includes('fee')) {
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

const renderFormattedText = (text, style) => {
    if (!text) return null;
    const rawParts = text.split(/(\*\*|\*)/g);
    const rendered = [];
    let isBold = false;
    
    rawParts.forEach((part, index) => {
        if (part === '**' || part === '*') {
            isBold = !isBold;
        } else if (part) {
            if (isBold) {
                rendered.push(
                    <Text key={index} style={{ fontWeight: 'bold' }}>
                        {part}
                    </Text>
                );
            } else {
                rendered.push(part);
            }
        }
    });
    
    return (
        <Text style={style}>
            {rendered}
        </Text>
    );
};

const AiAvatar = () => (
    <LinearGradient
        colors={[COLORS.primary, '#1E8F6A']}
        style={styles.bubbleAiAvatar}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
    >
        <MaterialCommunityIcons name="robot" size={15} color="#FFFFFF" />
    </LinearGradient>
);

const AiAssistantScreen = ({ navigation }) => {
    const { user } = useAuth();
    const [profile, setProfile] = useState({});
    const [messages, setMessages] = useState([
        {
            id: 'welcome',
            sender: 'ai',
            text: "👋 Hi! I'm **Paisa AI**, your personal finance assistant.\n\nI can help you track spending, analyze patterns, suggest savings, and much more. What would you like to know?",
            type: 'text',
            time: '9:00 AM'
        }
    ]);
    const [inputText, setInputText] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const flatListRef = useRef(null);

    // Bouncing Dots Typing Animation
    const dot1 = useRef(new Animated.Value(0.3)).current;
    const dot2 = useRef(new Animated.Value(0.3)).current;
    const dot3 = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
        let animation;
        if (isTyping) {
            const animate = (dot, delay) => {
                return Animated.loop(
                    Animated.sequence([
                        Animated.delay(delay),
                        Animated.timing(dot, {
                            toValue: 1.0,
                            duration: 350,
                            useNativeDriver: true
                        }),
                        Animated.timing(dot, {
                            toValue: 0.3,
                            duration: 350,
                            useNativeDriver: true
                        }),
                        Animated.delay(300)
                    ])
                );
            };
            
            animation = Animated.parallel([
                animate(dot1, 0),
                animate(dot2, 150),
                animate(dot3, 300)
            ]);
            animation.start();
        } else {
            dot1.setValue(0.3);
            dot2.setValue(0.3);
            dot3.setValue(0.3);
        }
        return () => {
            if (animation) animation.stop();
        };
    }, [isTyping]);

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

    // ─── Real Voice Recognition ───────────────────────────────────────────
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
            if (transcript) setInputText(transcript);
        });

        const errorSubscription = ExpoSpeechRecognitionModule.addListener('error', (event) => {
            console.warn('[Voice Error]:', event.error, event.message);
            setIsRecordingVoice(false);
            const errStr = String(event.error || '');
            // Ignore standard "no-speech" or "no_match" errors silently unless user actively asked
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
            // Best practice: Abort on unmount to release native audio resource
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
                // Request permissions dynamically before start
                const permissionResult = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
                if (!permissionResult.granted) {
                    Alert.alert(
                        '🎤 Permission Denied',
                        'Microphone and Speech Recognition permissions are required to use voice input.',
                        [{ text: 'OK' }]
                    );
                    return;
                }
                setInputText('');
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



    useEffect(() => {
        SecureStore.getItemAsync('cached_profile').then(cached => {
            if (cached) {
                try {
                    const parsed = JSON.parse(cached);
                    setProfile(parsed);
                    const name = parsed.display_name || parsed.email?.split('@')[0] || 'User';
                    setMessages(prev => prev.map(m => m.id === 'welcome' ? {
                        ...m,
                        text: `👋 Hi ${name}! I'm **Paisa AI**, your personal finance assistant.\n\nI can help you track spending, analyze patterns, suggest savings, and much more. What would you like to know?`
                    } : m));
                } catch (_) {}
            }
        });
    }, []);

    useEffect(() => {
        const keyboardDidShowListener = Keyboard.addListener(
            'keyboardDidShow',
            () => {
                scrollToBottom();
            }
        );
        return () => {
            keyboardDidShowListener.remove();
        };
    }, []);

    const scrollToBottom = () => {
        setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
    };

    const handleSend = async (textToSend) => {
        const text = textToSend || inputText;
        if (!text.trim()) return;

        if (!textToSend) setInputText('');

        const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        // 1. Add User Message
        const userMsg = {
            id: String(Date.now()),
            sender: 'user',
            text: text,
            type: 'text',
            time: nowTime
        };
        setMessages(prev => [...prev, userMsg]);
        scrollToBottom();

        // 2. Trigger Typing Indicator
        setIsTyping(true);

        try {
            // 3. Request parse from Backend
            const res = await api.post('/api/ai/parse', { prompt: text });
            
            if (res.data.success) {
                const parsed = res.data.data;
                
                if (parsed.is_greeting) {
                    const aiMsg = {
                        id: String(Date.now() + 1),
                        sender: 'ai',
                        text: parsed.greeting_response,
                        type: parsed.top_expenses ? 'top_expenses' : (parsed.monthly_breakdown ? 'monthly_breakdown' : (parsed.insights_tips ? 'insights_tips' : 'text')),
                        time: nowTime,
                        monthlyBreakdown: parsed.monthly_breakdown,
                        topExpenses: parsed.top_expenses,
                        insightsTips: parsed.insights_tips
                    };
                    setMessages(prev => [...prev, aiMsg]);
                } else {
                    // 4. Add Transaction Card message
                    const aiMsg = {
                        id: String(Date.now() + 1),
                        sender: 'ai',
                        type: 'transaction_card',
                        parsedData: parsed,
                        status: 'pending', // pending, confirmed, cancelled
                        time: nowTime
                    };
                    setMessages(prev => [...prev, aiMsg]);
                }
            } else {
                throw new Error("Failed to parse prompt");
            }
        } catch (err) {
            console.log('[AI Parse Error]:', err.response?.data || err.message);
            const errorMsg = {
                id: String(Date.now() + 1),
                sender: 'ai',
                text: "Sorry, I couldn't parse that transaction statement. Please try again with details like amount, category, and account.",
                type: 'text',
                time: nowTime
            };
            setMessages(prev => [...prev, errorMsg]);
        } finally {
            setIsTyping(false);
            scrollToBottom();
        }
    };

    const handleConfirmTransaction = async (msgId, parsedData) => {
        try {
            const userId = String(user);
            const amountVal = parseFloat(parsedData.amount);
            const finalAmount = parsedData.type === 'expense' ? -Math.abs(amountVal) : Math.abs(amountVal);

            const payload = {
                user_id: userId,
                description: parsedData.description || 'AI Transaction',
                amount: finalAmount,
                category: parsedData.category,
                account: parsedData.account,
                date: parsedData.date
            };

            const res = await api.post('/api/transactions', payload);
            if (res.data.success) {
                // Update message status to 'confirmed'
                setMessages(prev => prev.map(m => m.id === msgId ? { ...m, status: 'confirmed' } : m));
                DeviceEventEmitter.emit('refresh_transactions');
            }
        } catch (error) {
            console.log('[AI Save Error]:', error.response?.data || error.message);
            Alert.alert('Error', 'Failed to save transaction');
        }
    };

    const handleCancelTransaction = (msgId) => {
        setMessages(prev => prev.map(m => m.id === msgId ? { ...m, status: 'cancelled' } : m));
    };

    const handleClearChat = () => {
        Alert.alert(
            "Clear Chat",
            "Are you sure you want to clear this conversation history?",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Clear",
                    style: "destructive",
                    onPress: () => {
                        const name = profile.display_name || profile.email?.split('@')[0] || 'User';
                        setMessages([
                            {
                                id: 'welcome',
                                sender: 'ai',
                                text: `👋 Hi ${name}! I'm **Paisa AI**, your personal finance assistant.\n\nI can help you track spending, analyze patterns, suggest savings, and much more. What would you like to know?`,
                                type: 'text',
                                time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                            }
                        ]);
                    }
                }
            ]
        );
    };

    const renderChipIcon = (chip) => {
        if (chip.library === 'Feather') {
            return <Feather name={chip.icon} size={13} color={COLORS.primary} style={{ marginRight: 6 }} />;
        }
        return <MaterialCommunityIcons name={chip.icon} size={13} color={COLORS.primary} style={{ marginRight: 6 }} />;
    };

    const renderMessage = ({ item }) => {
        if (item.sender === 'user') {
            return (
                <View style={styles.userMsgContainer}>
                    <View style={styles.bubbleMeta}>
                        <LinearGradient
                            colors={[COLORS.primary, '#1E8F6A']}
                            style={styles.userBubble}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                        >
                            <Text style={styles.userText}>{item.text}</Text>
                        </LinearGradient>
                        <Text style={[styles.bubbleTime, styles.bubbleTimeRight]}>{item.time || '9:02 AM'}</Text>
                    </View>
                </View>
            );
        }

        // Assistant Message
        if (item.type === 'text') {
            return (
                <View style={styles.aiMsgContainer}>
                    <AiAvatar />
                    <View style={styles.bubbleMeta}>
                        <View style={styles.aiBubble}>
                            {renderFormattedText(item.text, styles.aiText)}
                        </View>
                        <Text style={styles.bubbleTime}>{item.time || '9:00 AM'}</Text>
                    </View>
                </View>
            );
        }

        // Custom Top Expenses Card
        if (item.type === 'top_expenses') {
            const data = item.topExpenses;
            if (!data || !data.transactions) return null;
            return (
                <View style={styles.aiMsgContainer}>
                    <AiAvatar />
                    <View style={styles.bubbleMeta}>
                        {item.text ? (
                            <View style={[styles.aiBubble, { marginBottom: 12 }]}>
                                {renderFormattedText(item.text, styles.aiText)}
                            </View>
                        ) : null}
                        <View style={styles.breakdownCard}>
                            {/* Header */}
                            <View style={styles.breakdownHeader}>
                                <View style={styles.breakdownIconBg}>
                                    <Ionicons name="receipt" size={16} color={COLORS.primary} />
                                </View>
                                <View style={styles.breakdownHeaderText}>
                                    <Text style={styles.breakdownTitle}>Top Expenses</Text>
                                    <Text style={styles.breakdownSubtitle}>Highest transactions this month</Text>
                                </View>
                            </View>

                            {/* Transaction Rows */}
                            <View style={styles.txListSection}>
                                {data.transactions.map((tx, idx) => {
                                    const styleConfig = getCategoryStyles(tx.category);
                                    const isLast = idx === data.transactions.length - 1;
                                    return (
                                        <View key={idx} style={[styles.txRowContainer, isLast && { borderBottomWidth: 0 }]}>
                                            <View style={[styles.txIconBg, { backgroundColor: styleConfig.bg }]}>
                                                <MaterialCommunityIcons name={styleConfig.icon} size={18} color={styleConfig.fg} />
                                            </View>
                                            <View style={styles.txInfoCol}>
                                                <Text style={styles.txDescText} numberOfLines={1}>
                                                    {tx.description}
                                                </Text>
                                                <Text style={styles.txMetaText}>
                                                    {tx.category} · {tx.date}
                                                </Text>
                                            </View>
                                            <View style={styles.txAmountCol}>
                                                <Text style={styles.txAmountText}>{tx.amount}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                                {data.transactions.length === 0 && (
                                    <Text style={styles.emptyText}>No transactions found</Text>
                                )}
                            </View>

                            {/* Action Button */}
                            <TouchableOpacity 
                                style={styles.reportBtn}
                                onPress={() => navigation.navigate('Reports')}
                            >
                                <Text style={styles.reportBtnText}>View Full Ledger</Text>
                                <Feather name="arrow-right" size={14} color="#FFFFFF" style={{ marginLeft: 6 }} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.bubbleTime}>{item.time || '9:00 AM'}</Text>
                    </View>
                </View>
            );
        }

        // Custom Monthly Breakdown Card
        if (item.type === 'monthly_breakdown') {
            const data = item.monthlyBreakdown;
            if (!data) return null;
            return (
                <View style={styles.aiMsgContainer}>
                    <AiAvatar />
                    <View style={styles.bubbleMeta}>
                        {item.text ? (
                            <View style={[styles.aiBubble, { marginBottom: 12 }]}>
                                {renderFormattedText(item.text, styles.aiText)}
                            </View>
                        ) : null}
                        <View style={styles.breakdownCard}>
                            {/* Header */}
                            <View style={styles.breakdownHeader}>
                                <View style={styles.breakdownIconBg}>
                                    <Ionicons name="bar-chart" size={16} color="#00C853" />
                                </View>
                                <View style={styles.breakdownHeaderText}>
                                    <Text style={styles.breakdownTitle}>Monthly Breakdown</Text>
                                    <Text style={styles.breakdownSubtitle}>{data.date_range}</Text>
                                </View>
                            </View>

                            {/* Summary Columns */}
                            <View style={styles.summaryRow}>
                                <View style={styles.summaryCol}>
                                    <Text style={styles.summaryLabel}>Spent</Text>
                                    <Text style={[styles.summaryValue, { color: '#EF4444' }]}>{data.spent}</Text>
                                </View>
                                <View style={styles.summaryCol}>
                                    <Text style={styles.summaryLabel}>Income</Text>
                                    <Text style={[styles.summaryValue, { color: '#10B981' }]}>{data.income}</Text>
                                </View>
                                <View style={styles.summaryCol}>
                                    <Text style={styles.summaryLabel}>Saved</Text>
                                    <Text style={[styles.summaryValue, { color: '#00C853' }]}>{data.saved}</Text>
                                </View>
                            </View>

                            {/* Progress Bars */}
                            <View style={styles.progressSection}>
                                {data.categories.map((cat, idx) => {
                                    const styleConfig = getCategoryStyles(cat.category);
                                    return (
                                        <View key={idx} style={styles.progressRowContainer}>
                                            <View style={styles.progressInfoRow}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                    <MaterialCommunityIcons name={styleConfig.icon} size={15} color={styleConfig.fg} style={{ marginRight: 6 }} />
                                                    <Text style={styles.progressCatName}>{cat.category}</Text>
                                                </View>
                                                <Text style={styles.progressCatValue}>{cat.amount} · {cat.percentage}%</Text>
                                            </View>
                                            <View style={styles.progressBarTrack}>
                                                <View style={[styles.progressBarFill, { width: `${cat.percentage}%`, backgroundColor: styleConfig.fg }]} />
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>

                            {/* Action Button */}
                            <TouchableOpacity 
                                style={styles.reportBtn}
                                onPress={() => navigation.navigate('Reports')}
                            >
                                <Text style={styles.reportBtnText}>View Full Report</Text>
                                <Feather name="arrow-right" size={14} color="#FFFFFF" style={{ marginLeft: 6 }} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.bubbleTime}>{item.time || '9:00 AM'}</Text>
                    </View>
                </View>
            );
        }

        // Custom Insights Tips Card
        if (item.type === 'insights_tips') {
            const tips = item.insightsTips;
            if (!tips) return null;
            
            const circledNumbers = { 1: '①', 2: '②', 3: '③', 4: '④', 5: '⑤' };
            
            return (
                <View style={styles.aiMsgContainer}>
                    <AiAvatar />
                    <View style={styles.bubbleMeta}>
                        {item.text ? (
                            <View style={[styles.aiBubble, { marginBottom: 12 }]}>
                                {renderFormattedText(item.text, styles.aiText)}
                            </View>
                        ) : null}
                        <View style={styles.insightsCard}>
                            <Text style={styles.insightsHeader}>Here are 3 smart tips based on your habits 💡</Text>
                            
                            <View style={styles.tipsList}>
                                {tips.map((tip, idx) => (
                                    <View key={idx} style={styles.tipRow}>
                                        <Text style={[styles.tipNumber, { color: tip.color }]}>
                                            {circledNumbers[tip.id] || '•'}
                                        </Text>
                                        <View style={styles.tipContent}>
                                            <Text style={[styles.tipTitle, { color: tip.color }]}>{tip.title}</Text>
                                            <Text style={styles.tipDesc}>{tip.description}</Text>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        </View>
                        <Text style={styles.bubbleTime}>{item.time || '9:00 AM'}</Text>
                    </View>
                </View>
            );
        }

        // Custom Transaction Card
        if (item.type === 'transaction_card') {
            const { amount, category, account, date, description, type } = item.parsedData;
            const styleConfig = getCategoryStyles(category);
            const isConfirmed = item.status === 'confirmed';
            const isCancelled = item.status === 'cancelled';
            const isIncome = type === 'income';

            return (
                <View style={styles.aiMsgContainer}>
                    <AiAvatar />
                    <View style={styles.bubbleMeta}>
                        <View style={[styles.cardBubble, isConfirmed && styles.confirmedCard, isCancelled && styles.cancelledCard]}>
                            <View style={styles.cardHeader}>
                                <Text style={styles.cardHeaderTitle}>✨ AI Parsed Transaction</Text>
                                {isConfirmed && <View style={styles.statusBadgeConfirmed}><Text style={styles.statusBadgeText}>SAVED</Text></View>}
                                {isCancelled && <View style={styles.statusBadgeCancelled}><Text style={styles.statusBadgeText}>CANCELLED</Text></View>}
                            </View>

                            <View style={styles.cardBody}>
                                {/* Title & Amount */}
                                <View style={styles.cardAmountRow}>
                                    <Text style={styles.cardTitle} numberOfLines={1}>{description}</Text>
                                    <Text style={[styles.cardAmount, { color: isIncome ? '#00C853' : '#F43F5E' }]}>
                                        {isIncome ? '+' : '-'}₹{amount.toFixed(2)}
                                    </Text>
                                </View>

                                {/* Details Grid */}
                                <View style={styles.cardGrid}>
                                    <View style={styles.cardGridRow}>
                                        <MaterialCommunityIcons name="tag-outline" size={16} color={COLORS.textMuted} />
                                        <Text style={styles.cardGridLabel}>Category:</Text>
                                        <View style={[styles.categoryBadge, { backgroundColor: styleConfig.bg }]}>
                                            <MaterialCommunityIcons name={styleConfig.icon} size={12} color={styleConfig.fg} style={{ marginRight: 4 }} />
                                            <Text style={[styles.categoryText, { color: styleConfig.fg }]}>{category}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardGridRow}>
                                        <Ionicons name="wallet-outline" size={16} color={COLORS.textMuted} />
                                        <Text style={styles.cardGridLabel}>Wallet:</Text>
                                        <Text style={styles.cardGridValue}>{account}</Text>
                                    </View>

                                    <View style={styles.cardGridRow}>
                                        <Feather name="calendar" size={16} color={COLORS.textMuted} />
                                        <Text style={styles.cardGridLabel}>Date:</Text>
                                        <Text style={styles.cardGridValue}>
                                            {new Date(date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                                        </Text>
                                    </View>
                                </View>

                                {/* Buttons */}
                                {item.status === 'pending' && (
                                    <View style={styles.cardActions}>
                                        <TouchableOpacity 
                                            style={styles.cancelButton}
                                            onPress={() => handleCancelTransaction(item.id)}
                                        >
                                            <Text style={styles.cancelButtonText}>Cancel</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity 
                                            style={styles.confirmButton}
                                            onPress={() => handleConfirmTransaction(item.id, item.parsedData)}
                                        >
                                            <Text style={styles.confirmButtonText}>Confirm & Save</Text>
                                        </TouchableOpacity>
                                    </View>
                                )}
                            </View>
                        </View>
                        <Text style={styles.bubbleTime}>{item.time || '9:00 AM'}</Text>
                    </View>
                </View>
            );
        }

        return null;
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <LinearGradient
                colors={[COLORS.primary, '#1E8F6A']}
                style={styles.header}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
            >
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Feather name="arrow-left" size={20} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={styles.headerAvatar}>
                        <MaterialCommunityIcons name="robot" size={20} color="#FFFFFF" />
                    </View>
                    <View style={styles.headerInfo}>
                        <Text style={styles.headerTitle}>Paisa AI</Text>
                        <View style={styles.statusRow}>
                            <View style={styles.statusDot} />
                            <Text style={styles.statusText}>Online · Powered by AI</Text>
                        </View>
                    </View>
                </View>
                <View style={styles.headerActions}>
                    <TouchableOpacity onPress={handleClearChat} style={styles.headerActionBtn}>
                        <Feather name="trash-2" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={styles.headerActionBtn}
                        onPress={() => Alert.alert("AI Assistant Help", "Type statements like 'Spent 500 on groceries' or ask questions like 'How can I save more this month?'")}
                    >
                        <Feather name="help-circle" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>
            </LinearGradient>

            {/* Quick Suggestion Chips */}
            <View style={styles.chipArea}>
                <Text style={styles.chipLabel}>Ask me anything</Text>
                <ScrollView 
                    horizontal 
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                >
                    {QUICK_CHIPS.map((chip, index) => (
                        <TouchableOpacity 
                            key={index} 
                            style={styles.quickChip}
                            onPress={() => handleSend(chip.text)}
                        >
                            {renderChipIcon(chip)}
                            <Text style={styles.quickChipText}>{chip.text}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {/* Chat Message List */}
                <FlatList
                    ref={flatListRef}
                    data={messages}
                    renderItem={renderMessage}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.chatList}
                    onContentSizeChange={scrollToBottom}
                />

                {/* Typing Indicator */}
                {isTyping && (
                    <View style={styles.typingContainer}>
                        <AiAvatar />
                        <View style={styles.typingBubble}>
                            <Animated.View style={[styles.typingDot, { opacity: dot1 }]} />
                            <Animated.View style={[styles.typingDot, { opacity: dot2 }]} />
                            <Animated.View style={[styles.typingDot, { opacity: dot3 }]} />
                        </View>
                    </View>
                )}

                {/* Input Area */}
                <View style={styles.inputContainer}>
                    <TouchableOpacity style={styles.attachBtn}>
                        <Feather name="paperclip" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                    <View style={styles.textInputWrap}>
                        <TextInput
                            style={styles.input}
                            placeholder={isRecordingVoice ? "🎙️ Listening... Speak now" : "Ask Paisa AI anything…"}
                            placeholderTextColor={isRecordingVoice ? COLORS.primary : COLORS.textMuted}
                            value={inputText}
                            onChangeText={setInputText}
                            onSubmitEditing={() => handleSend()}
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
                                    color={isRecordingVoice ? '#EF4444' : COLORS.textMuted} 
                                />
                            </Animated.View>
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity 
                        style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
                        onPress={() => handleSend()}
                        disabled={!inputText.trim()}
                    >
                        <Feather name="send" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        paddingTop: Platform.OS === 'ios' ? 50 : 14,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    headerAvatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        borderWidth: 2,
        borderColor: 'rgba(255, 255, 255, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    headerInfo: {
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 2,
    },
    statusDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: '#4ADE80',
        marginRight: 5,
    },
    statusText: {
        fontSize: 12,
        color: 'rgba(255, 255, 255, 0.85)',
        fontWeight: '500',
    },
    headerActions: {
        flexDirection: 'row',
        gap: 8,
    },
    headerActionBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    chipArea: {
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1.5,
        borderBottomColor: COLORS.border,
    },
    chipLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 10,
    },
    chipRow: {
        flexDirection: 'row',
        gap: 8,
    },
    quickChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#FFFFFF',
        borderColor: '#E2E8F0',
        borderWidth: 1,
        marginRight: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
        elevation: 1,
    },
    quickChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: COLORS.text,
    },
    chatList: {
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.lg,
        paddingBottom: 30,
    },
    userMsgContainer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginBottom: 16,
    },
    bubbleMeta: {
        flexDirection: 'column',
        maxWidth: '80%',
    },
    userBubble: {
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderRadius: 18,
        borderBottomRightRadius: 4,
    },
    userText: {
        fontSize: 15,
        color: '#FFFFFF',
        lineHeight: 20,
    },
    aiMsgContainer: {
        flexDirection: 'row',
        marginBottom: 16,
        alignItems: 'flex-start',
    },
    bubbleAiAvatar: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
        marginTop: 4,
    },
    aiBubble: {
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderRadius: 18,
        borderBottomLeftRadius: 4,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 5,
        elevation: 1,
    },
    aiText: {
        fontSize: 15,
        color: COLORS.text,
        lineHeight: 22,
    },
    bubbleTime: {
        fontSize: 10,
        fontWeight: '500',
        color: COLORS.textMuted,
        marginTop: 4,
        paddingHorizontal: 4,
    },
    bubbleTimeRight: {
        textAlign: 'right',
    },
    cardBubble: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        borderBottomLeftRadius: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: COLORS.border,
    },
    confirmedCard: {
        borderColor: '#C2EFEB',
        backgroundColor: '#F7FCFA',
    },
    cancelledCard: {
        borderColor: '#E8ECF4',
        backgroundColor: '#FAFBFD',
        opacity: 0.7,
    },
    cardHeader: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardHeaderTitle: {
        fontSize: 13,
        fontWeight: 'bold',
        color: COLORS.primary,
    },
    statusBadgeConfirmed: {
        backgroundColor: '#E6F8F0',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    statusBadgeCancelled: {
        backgroundColor: '#F5F5F5',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    statusBadgeText: {
        fontSize: 9,
        fontWeight: 'bold',
        color: COLORS.textMuted,
    },
    cardBody: {
        padding: 16,
    },
    cardAmountRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: COLORS.text,
        flex: 1,
        marginRight: 10,
    },
    cardAmount: {
        fontSize: 20,
        fontWeight: '900',
    },
    cardGrid: {
        marginBottom: 16,
        gap: 10,
    },
    cardGridRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    cardGridLabel: {
        fontSize: 13,
        color: COLORS.textMuted,
        marginLeft: 8,
        width: 70,
    },
    cardGridValue: {
        fontSize: 13,
        color: COLORS.text,
        fontWeight: '600',
    },
    categoryBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    categoryText: {
        fontSize: 11,
        fontWeight: 'bold',
    },
    cardActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
        gap: 10,
    },
    cancelButton: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#F5F6F8',
        alignItems: 'center',
    },
    cancelButtonText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: COLORS.textMuted,
    },
    confirmButton: {
        flex: 2,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: COLORS.primary,
        alignItems: 'center',
    },
    confirmButtonText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    typingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: SPACING.md,
        marginBottom: 16,
    },
    typingBubble: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 16,
        borderTopLeftRadius: 4,
        paddingHorizontal: 16,
        paddingVertical: 14,
        minWidth: 56,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.02,
        shadowRadius: 3,
        elevation: 1,
    },
    typingDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: COLORS.primary,
        marginHorizontal: 3,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
        paddingBottom: Platform.OS === 'ios' ? 24 : 10,
    },
    attachBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F5F6F8',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    textInputWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        paddingHorizontal: 16,
        marginRight: 10,
        height: 48,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    input: {
        flex: 1,
        fontSize: 14,
        color: COLORS.text,
    },
    micBtn: {
        padding: 4,
    },
    sendBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 3,
    },
    sendBtnDisabled: {
        backgroundColor: '#B2DFDB',
        shadowOpacity: 0,
        elevation: 0,
    },
    breakdownCard: {
        width: 290,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 1,
    },
    breakdownHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
    },
    breakdownIconBg: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#E6F8F0',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    breakdownHeaderText: {
        flex: 1,
    },
    breakdownTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    breakdownSubtitle: {
        fontSize: 11,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: '#F5F6F8',
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
    },
    summaryCol: {
        alignItems: 'center',
        flex: 1,
    },
    summaryLabel: {
        fontSize: 10,
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: 13,
        fontWeight: 'bold',
    },
    progressSection: {
        marginBottom: 16,
    },
    progressRowContainer: {
        marginBottom: 12,
    },
    progressInfoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    progressCatName: {
        fontSize: 12,
        fontWeight: '600',
        color: COLORS.text,
    },
    progressCatValue: {
        fontSize: 11,
        color: COLORS.textMuted,
    },
    progressBarTrack: {
        height: 6,
        backgroundColor: '#E8ECF4',
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 3,
    },
    reportBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.primary,
        borderRadius: 12,
        paddingVertical: 10,
    },
    reportBtnText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    insightsCard: {
        width: 290,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 1,
    },
    insightsHeader: {
        fontSize: 14,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 16,
        lineHeight: 20,
    },
    tipsList: {
        gap: 12,
    },
    tipRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 8,
    },
    tipNumber: {
        fontSize: 16,
        fontWeight: 'bold',
        marginRight: 8,
        marginTop: 1,
    },
    tipContent: {
        flex: 1,
    },
    tipTitle: {
        fontSize: 13,
        fontWeight: 'bold',
        marginBottom: 2,
    },
    tipDesc: {
        fontSize: 12,
        color: '#475569',
        lineHeight: 16,
    },
    txListSection: {
        marginBottom: 16,
        paddingHorizontal: 2,
    },
    txRowContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F0F2F6',
    },
    txIconBg: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    txInfoCol: {
        flex: 1,
        justifyContent: 'center',
    },
    txDescText: {
        fontSize: 13.5,
        fontWeight: '600',
        color: COLORS.text,
    },
    txMetaText: {
        fontSize: 11.5,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    txAmountCol: {
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    txAmountText: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#EF4444',
    },
    emptyText: {
        textAlign: 'center',
        color: COLORS.textMuted,
        fontSize: 13,
        marginVertical: 12,
    }
});

export default AiAssistantScreen;
