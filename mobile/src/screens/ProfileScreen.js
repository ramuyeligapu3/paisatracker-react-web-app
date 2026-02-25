// src/screens/ProfileScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator, Switch, Dimensions } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import Input from '../components/Input';
import Button from '../components/Button';

const { width } = Dimensions.get('window');

const CURRENCIES = [
    { code: "INR", label: "Indian Rupee (₹)" },
    { code: "USD", label: "US Dollar ($)" },
    { code: "EUR", label: "Euro (€)" },
];

const ProfileScreen = ({ navigation }) => {
    const { logout } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [view, setView] = useState('main'); // 'main', 'account', 'preferences', 'security'
    const [profile, setProfile] = useState({ email: '', display_name: '', currency: 'INR', email_digest: true });

    // Password change state
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [changingPassword, setChangingPassword] = useState(false);

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        try {
            setLoading(true);
            const res = await api.get('/auth/me');
            if (res.data.success) {
                setProfile(res.data.data);
            }
        } catch (err) {
            console.log('[Profile Fetch Error]:', err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateProfile = async () => {
        try {
            setSaving(true);
            const res = await api.patch('/auth/profile', {
                display_name: profile.display_name,
                currency: profile.currency,
                email_digest: profile.email_digest
            });
            if (res.data.success) {
                Alert.alert('Success', 'Profile updated!');
                setView('main');
            }
        } catch (err) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to update profile');
        } finally {
            setSaving(false);
        }
    };

    const handleChangePassword = async () => {
        if (!currentPassword || !newPassword) {
            Alert.alert('Error', 'Please fill in both password fields');
            return;
        }
        if (newPassword.length < 6) {
            Alert.alert('Error', 'New password must be at least 6 characters');
            return;
        }

        try {
            setChangingPassword(true);
            const res = await api.patch('/auth/change-password', {
                current_password: currentPassword,
                new_password: newPassword
            });
            if (res.data.success) {
                Alert.alert('Success', 'Password updated!');
                setCurrentPassword('');
                setNewPassword('');
                setView('main');
            }
        } catch (err) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to update password');
        } finally {
            setChangingPassword(false);
        }
    };

    const renderSettingRow = (icon, title, subtitle, onPress, color = COLORS.text, iconBg = COLORS.primaryGlass) => (
        <TouchableOpacity
            style={styles.settingRow}
            onPress={onPress}
            activeOpacity={0.7}
        >
            <View style={[styles.settingIconContainer, { backgroundColor: iconBg }]}>
                <MaterialIcons name={icon} size={22} color={color === COLORS.danger ? COLORS.danger : COLORS.primary} />
            </View>
            <View style={styles.settingTextContainer}>
                <Text style={[styles.settingTitle, { color }]}>{title}</Text>
                {subtitle ? <Text style={styles.settingSubtitle}>{subtitle}</Text> : null}
            </View>
            <MaterialIcons name="chevron-right" size={24} color={COLORS.textMuted} />
        </TouchableOpacity>
    );

    const renderHeader = (title, subtitle, icon) => (
        <View style={styles.subHeroSection}>
            <TouchableOpacity onPress={() => setView('main')} style={styles.subHeroBackBtn}>
                <Ionicons name="arrow-back" size={24} color="white" />
            </TouchableOpacity>
            <View style={styles.subHeroIconWrapper}>
                <MaterialIcons name={icon} size={32} color="#D4AF37" />
            </View>
            <Text style={styles.subHeroTitle}>{title}</Text>
            {subtitle && <Text style={styles.subHeroSubtitle}>{subtitle}</Text>}
        </View>
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading Zen...</Text>
            </SafeAreaView>
        );
    }

    // --- Sub-sections ---

    if (view === 'account') {
        return (
            <SafeAreaView style={styles.container}>
                <ScrollView contentContainerStyle={styles.subScrollContent} showsVerticalScrollIndicator={false}>
                    {renderHeader('Account Information', 'Update your personal details', 'person-outline')}
                    <View style={styles.subMainCard}>
                        <Input
                            placeholder="Email Address (Linked)"
                            value={profile.email}
                            editable={false}
                            containerStyle={{ opacity: 0.6 }}
                        />
                        <View style={{ height: SPACING.md }} />
                        <Input
                            placeholder="Display Name"
                            value={profile.display_name}
                            onChangeText={(v) => setProfile({ ...profile, display_name: v })}
                        />
                        <Button
                            title="Save Changes"
                            onPress={handleUpdateProfile}
                            loading={saving}
                            style={{ marginTop: SPACING.xl }}
                        />
                    </View>
                </ScrollView>
            </SafeAreaView>
        );
    }

    if (view === 'preferences') {
        return (
            <SafeAreaView style={styles.container}>
                <ScrollView contentContainerStyle={styles.subScrollContent} showsVerticalScrollIndicator={false}>
                    {renderHeader('App Preferences', 'Customize your Zen experience', 'settings-suggest')}
                    <View style={styles.subMainCard}>
                        <Text style={styles.premiumLabel}>Functional Currency</Text>
                        <View style={styles.currencyGrid}>
                            {CURRENCIES.map((c) => (
                                <TouchableOpacity
                                    key={c.code}
                                    style={[styles.currencyChip, profile.currency === c.code && styles.activeChip]}
                                    onPress={() => setProfile({ ...profile, currency: c.code })}
                                >
                                    <Text style={[styles.chipText, profile.currency === c.code && styles.activeChipText]}>
                                        {c.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.premiumDivider} />

                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.toggleLabel}>Weekly Spend Digest</Text>
                                <Text style={styles.toggleSub}>Insightful email report of your expenses</Text>
                            </View>
                            <Switch
                                value={profile.email_digest}
                                onValueChange={(v) => setProfile({ ...profile, email_digest: v })}
                                trackColor={{ false: '#767577', true: COLORS.primary }}
                                thumbColor={profile.email_digest ? '#fff' : '#f4f3f4'}
                            />
                        </View>

                        <Button
                            title="Save Preferences"
                            onPress={handleUpdateProfile}
                            loading={saving}
                            style={{ marginTop: SPACING.xl }}
                        />
                    </View>
                </ScrollView>
            </SafeAreaView>
        );
    }

    if (view === 'security') {
        return (
            <SafeAreaView style={styles.container}>
                <ScrollView contentContainerStyle={styles.subScrollContent} showsVerticalScrollIndicator={false}>
                    {renderHeader('Security Center', 'Manage your password', 'security')}
                    <View style={styles.subMainCard}>
                        <Input
                            placeholder="Current Password"
                            secureTextEntry
                            value={currentPassword}
                            onChangeText={setCurrentPassword}
                        />
                        <View style={{ height: SPACING.md }} />
                        <Input
                            placeholder="New Password"
                            secureTextEntry
                            value={newPassword}
                            onChangeText={setNewPassword}
                        />
                        <Button
                            title="Update Security"
                            onPress={handleChangePassword}
                            loading={changingPassword}
                            variant="secondary"
                            style={{ marginTop: SPACING.xl }}
                        />
                    </View>
                </ScrollView>
            </SafeAreaView>
        );
    }

    // --- Main View ---

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Premium Hero Section */}
                <View style={styles.heroSection}>
                    <View style={styles.proBadgeContainer}>
                        <MaterialIcons name="workspace-premium" size={14} color="#D4AF37" />
                        <Text style={styles.proBadgeText}>PRO</Text>
                    </View>
                    <View style={styles.avatarGlow}>
                        <View style={styles.avatarContainer}>
                            <Text style={styles.avatarLetter}>
                                {profile.display_name?.charAt(0).toUpperCase() || profile.email?.charAt(0).toUpperCase() || '?'}
                            </Text>
                        </View>
                    </View>
                    <Text style={styles.heroName}>{profile.display_name || 'Zen User'}</Text>
                    <Text style={styles.heroEmail}>{profile.email}</Text>

                    <View style={styles.heroFooter}>
                        <MaterialIcons name="verified-user" size={14} color="rgba(255,255,255,0.8)" />
                        <Text style={styles.heroFooterText}>Protected Account</Text>
                    </View>
                </View>

                {/* Settings Card */}
                <View style={[styles.mainCard, { marginTop: -SPACING.xl }]}>
                    <Text style={styles.cardHeader}>Settings</Text>
                    {renderSettingRow('person-outline', 'Account Information', 'Display name and email', () => setView('account'), COLORS.text, 'rgba(78, 122, 94, 0.08)')}
                    <View style={styles.rowDivider} />
                    {renderSettingRow('settings-suggest', 'Preferences', 'Currency and notifications', () => setView('preferences'), COLORS.text, 'rgba(232, 141, 103, 0.08)')}
                    <View style={styles.rowDivider} />
                    {renderSettingRow('security', 'Security', 'Password and privacy', () => setView('security'), COLORS.text, 'rgba(133, 173, 200, 0.08)')}
                </View>

                <View style={[styles.mainCard, { marginTop: SPACING.lg }]}>
                    <Text style={styles.cardHeader}>Actions</Text>
                    {renderSettingRow('logout', 'Sign Out', 'Logout from all devices', logout, COLORS.danger, 'rgba(226, 125, 96, 0.08)')}
                </View>

                {/* Aesthetic Footer */}
                <View style={styles.premiumFooter}>
                    <View style={styles.footerLine} />
                    <TouchableOpacity
                        style={styles.aboutBtn}
                        onPress={() => Alert.alert('Paisaatracker', 'Your journey to financial freedom starts here. Built with love for your wallet.')}
                        activeOpacity={0.6}
                    >
                        <Text style={styles.aboutText}>About Us</Text>
                    </TouchableOpacity>
                    <View style={styles.versionBadge}>
                        <Text style={styles.versionLabel}>Version 1.0.0</Text>
                    </View>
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
    scrollContent: {
        paddingBottom: SPACING.xxl,
    },
    subScrollContent: {
        padding: SPACING.md,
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
    heroSection: {
        alignItems: 'center',
        paddingVertical: SPACING.xxl * 1.5,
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
    heroFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: SPACING.md,
        backgroundColor: 'rgba(255,255,255,0.1)',
        paddingHorizontal: 16,
        paddingVertical: 6,
        borderRadius: 20,
    },
    heroFooterText: {
        color: 'rgba(255,255,255,0.9)',
        fontSize: 12,
        fontWeight: '600',
        marginLeft: 6,
    },
    avatarGlow: {
        padding: 4,
        borderRadius: 45,
        backgroundColor: 'rgba(212, 175, 55, 0.2)', // Gold glow
        marginBottom: SPACING.md,
    },
    avatarContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#D4AF37', // Gold avatar background
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 8,
        shadowColor: '#D4AF37',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.4,
        shadowRadius: 10,
    },
    avatarLetter: {
        fontSize: 34,
        fontWeight: 'bold',
        color: '#1A362B', // Dark green text on gold
    },
    heroName: {
        fontSize: 26,
        fontWeight: '800',
        color: 'white',
        letterSpacing: 0.5,
    },
    heroEmail: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.7)',
        marginTop: 4,
        fontWeight: '500',
    },
    mainCard: {
        marginHorizontal: SPACING.md,
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.sm,
        paddingTop: SPACING.lg, // compensate for negative margin pulling it up
        elevation: 8,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
    },
    cardHeader: {
        fontSize: 12,
        fontWeight: 'bold',
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 2,
        marginLeft: SPACING.md,
        marginTop: SPACING.sm,
        marginBottom: SPACING.xs,
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: SPACING.md,
        borderRadius: BORDER_RADIUS.md,
    },
    settingIconContainer: {
        width: 42,
        height: 42,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.md,
    },
    settingTextContainer: {
        flex: 1,
    },
    settingTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: COLORS.text,
    },
    settingSubtitle: {
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 3,
    },
    rowDivider: {
        height: 1,
        backgroundColor: 'rgba(0,0,0,0.04)',
        marginLeft: 70, // Align with text after icon
        marginRight: SPACING.md,
    },
    subHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: SPACING.lg,
        paddingHorizontal: SPACING.md,
        backgroundColor: COLORS.card,
        elevation: 2,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
    },
    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 20,
        backgroundColor: COLORS.background,
        marginRight: SPACING.md,
    },
    subHeroSection: {
        alignItems: 'center',
        paddingTop: SPACING.xl,
        paddingBottom: SPACING.xxl * 1.5,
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
    subHeroBackBtn: {
        position: 'absolute',
        top: SPACING.xl,
        left: SPACING.md,
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.1)',
    },
    subHeroIconWrapper: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(212, 175, 55, 0.15)', // Gold tint
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.md,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    subHeroTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: 'white',
        letterSpacing: 0.5,
    },
    subHeroSubtitle: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.7)',
        marginTop: 4,
        fontWeight: '500',
    },
    subMainCard: {
        marginHorizontal: SPACING.md,
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.xl,
        marginTop: -SPACING.xl * 1.5, // Pulls the card rigidly up over the header line
        elevation: 8,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
    },
    premiumLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 1.5,
        marginBottom: SPACING.md,
    },
    premiumDivider: {
        height: 1,
        backgroundColor: 'rgba(0,0,0,0.05)',
        marginVertical: SPACING.xl,
    },
    currencyGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    currencyChip: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 14,
        backgroundColor: COLORS.background,
        borderWidth: 1.5,
        borderColor: 'transparent',
    },
    activeChip: {
        backgroundColor: 'white',
        borderColor: COLORS.primary,
        elevation: 4,
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
    },
    chipText: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontWeight: '500',
    },
    activeChipText: {
        color: COLORS.primary,
        fontWeight: 'bold',
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    toggleLabel: {
        fontSize: 17,
        fontWeight: '700',
        color: COLORS.text,
    },
    toggleSub: {
        fontSize: 13,
        color: COLORS.textMuted,
        marginTop: 4,
        paddingRight: 10,
    },
    premiumFooter: {
        marginTop: SPACING.xxl,
        alignItems: 'center',
    },
    footerLine: {
        height: 1,
        backgroundColor: 'rgba(0,0,0,0.05)',
        width: width * 0.8,
        marginBottom: SPACING.xl,
    },
    aboutBtn: {
        paddingVertical: 10,
        paddingHorizontal: 24,
        borderRadius: 20,
        backgroundColor: 'rgba(78, 122, 94, 0.05)',
    },
    aboutText: {
        fontSize: 15,
        fontWeight: 'bold',
        color: COLORS.primary,
    },
    versionBadge: {
        marginTop: SPACING.sm,
        paddingVertical: 4,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(0,0,0,0.03)',
    },
    versionLabel: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
});

export default ProfileScreen;
