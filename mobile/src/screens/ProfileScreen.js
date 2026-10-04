import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Switch, Dimensions, Animated, DeviceEventEmitter, StatusBar, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { COLORS, DARK_COLORS } from '../theme/theme';
import * as SecureStore from 'expo-secure-store';

const { width } = Dimensions.get('window');

const ProfileScreen = ({ navigation }) => {
    const { logout } = useAuth();
    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState({ email: '', display_name: '' });
    const [darkMode, setDarkMode] = useState(false);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);
    const [purchaseHistory, setPurchaseHistory] = useState([]);
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    const activeColors = darkMode ? DARK_COLORS : COLORS;
    const skeletonBg = darkMode ? '#2C3530' : '#E5E7EB';

    // Animation value for skeleton
    const pulseAnim = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
        fetchProfile();
        fetchPurchaseHistory();

        SecureStore.getItemAsync('dark_mode_enabled').then(val => {
            if (val === 'true') {
                setDarkMode(true);
            }
        });

        const subscription = DeviceEventEmitter.addListener('refresh_profile', () => {
            fetchProfile();
            fetchPurchaseHistory();
        });

        // Start skeleton pulse animation
        Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 0.3,
                    duration: 800,
                    useNativeDriver: true,
                }),
            ])
        ).start();

        return () => {
            subscription.remove();
        };
    }, []);

    const fetchPurchaseHistory = async () => {
        try {
            const res = await api.get('/api/payments/my-history');
            if (res.data?.success && Array.isArray(res.data?.data)) {
                setPurchaseHistory(res.data.data);
            }
        } catch (err) {
            console.log('[Fetch Purchase History Error]:', err.message);
        }
    };

    const fetchProfile = async () => {
        try {
            setLoading(true);
            const res = await api.get('/auth/me');
            if (res.data.success) {
                setProfile(res.data.data);
                setNotificationsEnabled(res.data.data.email_digest !== false);
            }
        } catch (err) {
            console.log('[Profile Fetch Error]:', err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleToggleNotifications = async (value) => {
        setNotificationsEnabled(value);
        try {
            await api.patch('/auth/profile', {
                email_digest: value
            });
        } catch (err) {
            console.log('[Toggle Notifications Error]:', err.message);
        }
    };

    const handleToggleDarkMode = async (value) => {
        setDarkMode(value);
        await SecureStore.setItemAsync('dark_mode_enabled', value ? 'true' : 'false').catch(() => { });
        DeviceEventEmitter.emit('dark_mode_changed', value);
    };

    const handleAction = (title) => {
        Alert.alert(title, `${title} feature coming soon!`);
    };

    const renderSettingRow = (iconName, title, isSwitch = false, switchValue, onSwitchChange, isLast = false) => (
        <TouchableOpacity
            style={[
                styles.settingRow,
                !isLast && styles.settingRowBorder,
                !isLast && { borderBottomColor: activeColors.border }
            ]}
            onPress={() => {
                if (isSwitch) return;
                if (title === 'Personal Information') {
                    navigation.navigate('PersonalInfo');
                } else if (title === 'Purchase History') {
                    fetchPurchaseHistory();
                    setShowHistoryModal(true);
                } else if (title === 'Security & Privacy') {
                    navigation.navigate('SecurityPrivacy');
                } else if (title === 'Notifications') {
                    navigation.navigate('NotificationCenter');
                } else {
                    handleAction(title);
                }
            }}
            activeOpacity={isSwitch ? 1 : 0.7}
        >
            <View style={[styles.settingIconContainer, { backgroundColor: darkMode ? '#2C3530' : '#F3F4F6' }]}>
                <Feather name={iconName} size={20} color={activeColors.text} />
            </View>
            <Text style={[styles.settingTitle, { color: activeColors.text }]}>{title}</Text>
            {isSwitch ? (
                <Switch
                    value={switchValue}
                    onValueChange={onSwitchChange}
                    trackColor={{ false: darkMode ? '#323E37' : '#E5E7EB', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                    style={{ transform: [{ scaleX: 0.9 }, { scaleY: 0.9 }] }}
                />
            ) : (
                <Feather name="chevron-right" size={20} color={activeColors.textMuted} />
            )}
        </TouchableOpacity>
    );

    if (loading) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: activeColors.background }]}>
                <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
                <View style={[styles.header, { backgroundColor: activeColors.background }]}>
                    <TouchableOpacity style={styles.backButton} disabled>
                        <Feather name="arrow-left" size={24} color={activeColors.textMuted} />
                    </TouchableOpacity>
                    <Animated.View style={[styles.skeletonBlock, { width: 80, height: 24, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                    <View style={[styles.settingsBtn, { borderColor: activeColors.border, backgroundColor: activeColors.card }]}>
                        <Feather name="settings" size={20} color={activeColors.textMuted} />
                    </View>
                </View>

                <ScrollView contentContainerStyle={styles.scrollContent} scrollEnabled={false}>
                    <View style={styles.profileInfoContainer}>
                        <Animated.View style={[styles.skeletonAvatar, { opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        <Animated.View style={[styles.skeletonBlock, { width: 150, height: 20, marginBottom: 8, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        <Animated.View style={[styles.skeletonBlock, { width: 200, height: 16, marginBottom: 16, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        <Animated.View style={[styles.skeletonBlock, { width: 120, height: 24, borderRadius: 12, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                    </View>

                    <Animated.View style={[styles.skeletonBanner, { opacity: pulseAnim, backgroundColor: skeletonBg }]} />

                    <Animated.View style={[styles.skeletonBlock, { width: 80, height: 14, marginBottom: 12, marginLeft: 4, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                    <View style={[styles.sectionCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                        <View style={styles.settingRow}>
                            <Animated.View style={[styles.skeletonIcon, { opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                            <Animated.View style={[styles.skeletonBlock, { flex: 1, height: 20, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        </View>
                    </View>

                    <Animated.View style={[styles.skeletonBlock, { width: 100, height: 14, marginBottom: 12, marginLeft: 4, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                    <View style={[styles.sectionCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                        <View style={[styles.settingRow, styles.settingRowBorder, { borderBottomColor: activeColors.border }]}>
                            <Animated.View style={[styles.skeletonIcon, { opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                            <Animated.View style={[styles.skeletonBlock, { flex: 1, height: 20, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        </View>
                        <View style={[styles.settingRow, styles.settingRowBorder, { borderBottomColor: activeColors.border }]}>
                            <Animated.View style={[styles.skeletonIcon, { opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                            <Animated.View style={[styles.skeletonBlock, { flex: 1, height: 20, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        </View>
                        <View style={styles.settingRow}>
                            <Animated.View style={[styles.skeletonIcon, { opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                            <Animated.View style={[styles.skeletonBlock, { flex: 1, height: 20, opacity: pulseAnim, backgroundColor: skeletonBg }]} />
                        </View>
                    </View>
                </ScrollView>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: activeColors.background }]}>
            <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
            <View style={[styles.header, { backgroundColor: activeColors.background }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Feather name="arrow-left" size={24} color={activeColors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: activeColors.text }]}>Profile</Text>
                <TouchableOpacity style={[styles.settingsBtn, { backgroundColor: activeColors.card, borderColor: activeColors.border }]} onPress={() => handleAction('Settings')}>
                    <Feather name="settings" size={20} color={activeColors.text} />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

                {/* Profile Info Section */}
                <View style={styles.profileInfoContainer}>
                    <View style={styles.avatarWrapper}>
                        <View style={[styles.avatarContainer, { backgroundColor: darkMode ? '#2C3530' : '#E5E7EB', borderColor: darkMode ? '#2C3530' : '#E5E7EB' }]}>
                            {profile.display_name?.trim() || profile.email?.trim() ? (
                                <Text style={[styles.avatarLetter, { color: darkMode ? '#E1E8E4' : '#9CA3AF' }]}>
                                    {(profile.display_name?.trim() || profile.email?.trim()).charAt(0).toUpperCase()}
                                </Text>
                            ) : (
                                <Feather name="user" size={38} color={darkMode ? '#E1E8E4' : '#9CA3AF'} />
                            )}
                        </View>
                        <TouchableOpacity style={styles.editAvatarBtn} onPress={() => handleAction('Change Avatar')}>
                            <Feather name="camera" size={12} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <Text style={[styles.profileName, { color: activeColors.text }]}>{profile.display_name || 'Zen User'}</Text>
                    <Text style={[styles.profileEmail, { color: activeColors.textMuted }]}>{profile.email}</Text>

                    <View style={[styles.verifiedBadge, { backgroundColor: darkMode ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5' }]}>
                        <Feather name="check-circle" size={12} color="#10B981" />
                        <Text style={styles.verifiedText}>Verified Account</Text>
                    </View>
                </View>

                {/* Pro Upgrade Banner */}
                <View style={[styles.proBanner, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                    <View style={styles.proBannerTopLine} />
                    <View style={styles.proBannerContent}>
                        <View style={styles.proBannerTextGroup}>
                            <Text style={[styles.proBannerTitle, { color: activeColors.text }]}>PaisaTracker Pro</Text>
                            <Text style={[styles.proBannerSubtitle, { color: activeColors.textMuted }]}>Get advanced analytics & reports</Text>
                        </View>
                        <TouchableOpacity style={styles.upgradeBtn} onPress={() => navigation.navigate('Billing')}>
                            <Text style={styles.upgradeBtnText}>Upgrade</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Account Section */}
                <Text style={[styles.sectionHeader, { color: activeColors.textMuted }]}>ACCOUNT</Text>
                <View style={[styles.sectionCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                    {renderSettingRow('user', 'Personal Information', false, null, null, false)}
                    {renderSettingRow('shopping-bag', 'Purchase History', false, null, null, true)}
                </View>

                {/* Preferences Section */}
                <Text style={[styles.sectionHeader, { color: activeColors.textMuted }]}>PREFERENCES</Text>
                <View style={[styles.sectionCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                    {renderSettingRow('bell', 'Notifications', true, notificationsEnabled, handleToggleNotifications, false)}
                    {renderSettingRow('shield', 'Security & Privacy')}
                    {renderSettingRow('moon', 'Dark Mode', true, darkMode, handleToggleDarkMode, true)}
                </View>

                {/* Logout Button */}
                <TouchableOpacity style={styles.logoutBtn} onPress={logout} activeOpacity={0.7}>
                    <Feather name="log-out" size={18} color="#EF4444" style={{ marginRight: 8, transform: [{ rotate: '180deg' }] }} />
                    <Text style={styles.logoutText}>Log Out</Text>
                </TouchableOpacity>

            </ScrollView>

            {/* Purchase History Full Screen Modal */}
            <Modal
                animationType="slide"
                transparent={false}
                visible={showHistoryModal}
                onRequestClose={() => setShowHistoryModal(false)}
            >
                <SafeAreaView style={[styles.container, { backgroundColor: activeColors.background }]}>
                    <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
                    {/* Modal Navigation Header */}
                    <View style={[styles.header, { backgroundColor: activeColors.background, borderBottomWidth: 1, borderBottomColor: activeColors.border, paddingBottom: 14 }]}>
                        <TouchableOpacity onPress={() => setShowHistoryModal(false)} style={styles.backButton}>
                            <Feather name="arrow-left" size={24} color={activeColors.text} />
                        </TouchableOpacity>
                        <Text style={[styles.headerTitle, { color: activeColors.text }]}>Purchase History</Text>
                        <TouchableOpacity onPress={fetchPurchaseHistory} style={[styles.settingsBtn, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                            <Feather name="refresh-cw" size={18} color={activeColors.text} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 20 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: activeColors.textMuted }}>
                                ALL TRANSACTIONS ({purchaseHistory.length})
                            </Text>
                        </View>

                        {purchaseHistory.length === 0 ? (
                            <View style={[styles.sectionCard, { backgroundColor: activeColors.card, borderColor: activeColors.border, padding: 32, alignItems: 'center', justifyContent: 'center', marginTop: 10 }]}>
                                <Feather name="shopping-bag" size={32} color={activeColors.textMuted} />
                                <Text style={{ color: activeColors.text, fontSize: 16, fontWeight: '800', marginTop: 12 }}>No Purchase History</Text>
                                <Text style={{ color: activeColors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>You haven't purchased any subscription plans yet.</Text>
                            </View>
                        ) : (
                            purchaseHistory.map((item, idx) => {
                                const statusRaw = String(typeof item.status === 'object' ? item.status?.value : item.status || '').toLowerCase();
                                const isSuccess = statusRaw === 'success' || statusRaw === 'captured';
                                const isPending = statusRaw === 'pending' || statusRaw === 'in_progress';

                                let statusBg = 'rgba(239, 68, 68, 0.12)';
                                let statusColor = '#EF4444';
                                let statusText = 'FAILED';

                                if (isSuccess) {
                                    statusBg = 'rgba(16, 185, 129, 0.15)';
                                    statusColor = '#10B981';
                                    statusText = 'SUCCESS';
                                } else if (isPending) {
                                    statusBg = 'rgba(245, 158, 11, 0.15)';
                                    statusColor = '#F59E0B';
                                    statusText = 'PENDING';
                                }

                                const formattedDate = typeof item.created_at === 'string' && item.created_at.includes('IST')
                                    ? item.created_at
                                    : item.created_at
                                        ? new Date(item.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                                        : 'Recent';

                                return (
                                    <View key={item.payment_id || idx} style={[styles.historyCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
                                        <View style={styles.historyRowTop}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.historyOrderId, { color: activeColors.text }]}>{item.order_id || item.payment_id}</Text>
                                                <Text style={[styles.historyDate, { color: activeColors.textMuted }]}>{formattedDate} · {item.gateway?.toUpperCase() || 'PAYU'}</Text>
                                            </View>
                                            <View style={[styles.historyStatusPill, { backgroundColor: statusBg }]}>
                                                <Text style={[styles.historyStatusText, { color: statusColor }]}>{statusText}</Text>
                                            </View>
                                        </View>

                                        <View style={[styles.historyDivider, { backgroundColor: activeColors.border }]} />

                                        <View style={styles.historyRowBottom}>
                                            <Text style={[styles.historySubDetail, { color: activeColors.textMuted }]}>
                                                ID: {item.payment_id}
                                            </Text>
                                            <Text style={[styles.historyAmount, { color: activeColors.text }]}>
                                                ₹{item.amount?.toLocaleString()}
                                            </Text>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </ScrollView>
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F9FAFB', // Light gray background identical to the image
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 12,
        backgroundColor: '#F9FAFB',
    },
    backButton: {
        width: 36,
        height: 36,
        justifyContent: 'center',
        alignItems: 'flex-start',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
    },
    settingsBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
        paddingTop: 20,
    },
    profileInfoContainer: {
        alignItems: 'center',
        marginBottom: 24,
    },
    avatarWrapper: {
        position: 'relative',
        marginBottom: 16,
    },
    avatarContainer: {
        width: 90,
        height: 90,
        borderRadius: 45,
        backgroundColor: '#E5E7EB',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: '#E5E7EB', // Gray ring mirroring the exact image ring
    },
    avatarLetter: {
        fontSize: 36,
        fontWeight: 'bold',
        color: '#9CA3AF',
    },
    editAvatarBtn: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#1DA1F2', // Cyan Blue badge
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#FFFFFF',
    },
    profileName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 4,
    },
    profileEmail: {
        fontSize: 13,
        color: '#6B7280',
        marginBottom: 12,
    },
    verifiedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ECFDF5', // Ultra light green
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 20,
    },
    verifiedText: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '700',
        marginLeft: 6,
    },
    proBanner: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        marginBottom: 32,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    proBannerTopLine: {
        height: 3,
        backgroundColor: '#10B981', // Wait - image shows green, adjusting line style
    },
    proBannerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
    },
    proBannerTextGroup: {
        flex: 1,
    },
    proBannerTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 4,
    },
    proBannerSubtitle: {
        fontSize: 11,
        color: '#6B7280',
    },
    upgradeBtn: {
        backgroundColor: '#1DA1F2',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8, // Square-ish buttons per the image
    },
    upgradeBtnText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 12,
    },
    sectionHeader: {
        fontSize: 11,
        fontWeight: '700',
        color: '#6B7280',
        letterSpacing: 0.5,
        marginBottom: 12,
        marginLeft: 4,
        textTransform: 'uppercase',
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    settingRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: '#F9FAFB',
    },
    settingIconContainer: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#F3F4F6', // Light gray square icon bg
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    settingTitle: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FEF2F2', // Light red bg
        paddingVertical: 14,
        borderRadius: 8, // Squarish logout block
        borderWidth: 1,
        borderColor: '#FEE2E2',
    },
    logoutText: {
        color: '#EF4444',
        fontWeight: '700',
        fontSize: 14,
    },
    skeletonBlock: {
        backgroundColor: '#E5E7EB',
        borderRadius: 8,
    },
    skeletonAvatar: {
        width: 90,
        height: 90,
        borderRadius: 45,
        backgroundColor: '#E5E7EB',
        marginBottom: 16,
    },
    skeletonBanner: {
        height: 80,
        backgroundColor: '#E5E7EB',
        borderRadius: 12,
        marginBottom: 32,
    },
    skeletonIcon: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#E5E7EB',
        marginRight: 16,
    },
    // Purchase History Styles
    historyCard: { padding: 14, borderRadius: 14, borderWidth: 1, marginBottom: 10 },
    historyRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    historyOrderId: { fontSize: 13, fontWeight: '800' },
    historyDate: { fontSize: 11, marginTop: 2 },
    historyStatusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
    historyStatusText: { fontSize: 10, fontWeight: '800' },
    historyDivider: { height: 1, marginVertical: 10 },
    historyRowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    historySubDetail: { fontSize: 11, fontWeight: '500' },
    historyAmount: { fontSize: 15, fontWeight: '900' },
});

export default ProfileScreen;
