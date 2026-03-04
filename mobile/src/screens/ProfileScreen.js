// src/screens/ProfileScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator, Switch, Dimensions } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { Feather, MaterialIcons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

const ProfileScreen = ({ navigation }) => {
    const { logout } = useAuth();
    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState({ email: '', display_name: '' });
    const [darkMode, setDarkMode] = useState(false);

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

    const handleAction = (title) => {
        Alert.alert(title, `${title} feature coming soon!`);
    };

    const renderSettingRow = (iconName, title, isSwitch = false, switchValue, onSwitchChange, isLast = false) => (
        <TouchableOpacity
            style={[styles.settingRow, !isLast && styles.settingRowBorder]}
            onPress={() => {
                if (isSwitch) return;
                if (title === 'Personal Information') {
                    navigation.navigate('PersonalInfo');
                } else {
                    handleAction(title);
                }
            }}
            activeOpacity={isSwitch ? 1 : 0.7}
        >
            <View style={styles.settingIconContainer}>
                <Feather name={iconName} size={20} color="#4B5563" />
            </View>
            <Text style={styles.settingTitle}>{title}</Text>
            {isSwitch ? (
                <Switch
                    value={switchValue}
                    onValueChange={onSwitchChange}
                    trackColor={{ false: '#E5E7EB', true: '#1DA1F2' }}
                    thumbColor="#FFFFFF"
                    style={{ transform: [{ scaleX: 0.9 }, { scaleY: 0.9 }] }}
                />
            ) : (
                <Feather name="chevron-right" size={20} color="#9CA3AF" />
            )}
        </TouchableOpacity>
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#1DA1F2" />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Profile</Text>
                <TouchableOpacity style={styles.settingsBtn} onPress={() => handleAction('Settings')}>
                    <Feather name="settings" size={20} color="#4B5563" />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

                {/* Profile Info Section */}
                <View style={styles.profileInfoContainer}>
                    <View style={styles.avatarWrapper}>
                        <View style={styles.avatarContainer}>
                            <Text style={styles.avatarLetter}>
                                {profile.display_name?.charAt(0).toUpperCase() || profile.email?.charAt(0).toUpperCase() || '?'}
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.editAvatarBtn} onPress={() => handleAction('Change Avatar')}>
                            <Feather name="camera" size={12} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.profileName}>{profile.display_name || 'Zen User'}</Text>
                    <Text style={styles.profileEmail}>{profile.email}</Text>

                    <View style={styles.verifiedBadge}>
                        <Feather name="check-circle" size={12} color="#10B981" />
                        <Text style={styles.verifiedText}>Verified Account</Text>
                    </View>
                </View>

                {/* Pro Upgrade Banner */}
                <View style={styles.proBanner}>
                    <View style={styles.proBannerTopLine} />
                    <View style={styles.proBannerContent}>
                        <View style={styles.proBannerTextGroup}>
                            <Text style={styles.proBannerTitle}>PaisaTracker Pro</Text>
                            <Text style={styles.proBannerSubtitle}>Get advanced analytics & reports</Text>
                        </View>
                        <TouchableOpacity style={styles.upgradeBtn} onPress={() => handleAction('Upgrade to Pro')}>
                            <Text style={styles.upgradeBtnText}>Upgrade</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Account Section */}
                <Text style={styles.sectionHeader}>ACCOUNT</Text>
                <View style={styles.sectionCard}>
                    {renderSettingRow('user', 'Personal Information', false, null, null, true)}
                </View>

                {/* Preferences Section */}
                <Text style={styles.sectionHeader}>PREFERENCES</Text>
                <View style={styles.sectionCard}>
                    {renderSettingRow('bell', 'Notifications')}
                    {renderSettingRow('shield', 'Security & Privacy')}
                    {renderSettingRow('moon', 'Dark Mode', true, darkMode, setDarkMode, true)}
                </View>

                {/* Logout Button */}
                <TouchableOpacity style={styles.logoutBtn} onPress={logout} activeOpacity={0.7}>
                    <Feather name="log-out" size={18} color="#EF4444" style={{ marginRight: 8, transform: [{ rotate: '180deg' }] }} />
                    <Text style={styles.logoutText}>Log Out</Text>
                </TouchableOpacity>

            </ScrollView>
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
        paddingHorizontal: 24,
        paddingTop: 16,
        paddingBottom: 8,
        backgroundColor: '#F9FAFB',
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
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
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
});

export default ProfileScreen;
