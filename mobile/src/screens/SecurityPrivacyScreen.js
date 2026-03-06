// src/screens/SecurityPrivacyScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';

const SecurityPrivacyScreen = ({ navigation }) => {
    const insets = useSafeAreaInsets();
    const [biometricEnabled, setBiometricEnabled] = useState(false);
    const [appLockEnabled, setAppLockEnabled] = useState(false);

    useEffect(() => {
        loadPreferences();
    }, []);

    const loadPreferences = async () => {
        try {
            const bioStatus = await SecureStore.getItemAsync('biometricsEnabled');
            setBiometricEnabled(bioStatus === 'true');

            // For now, assume App Lock is synced with biometrics if we don't have a separate flag
            const lockStatus = await SecureStore.getItemAsync('appLockEnabled');
            // If it's null, we default it to true since we hardcoded 30 seconds globally currently
            setAppLockEnabled(lockStatus !== 'false');
        } catch (e) {
            console.log('Failed to load preferences', e);
        }
    };

    const toggleBiometric = async (value) => {
        setBiometricEnabled(value);
        await SecureStore.setItemAsync('biometricsEnabled', value ? 'true' : 'false');
    };

    const toggleAppLock = async (value) => {
        setAppLockEnabled(value);
        await SecureStore.setItemAsync('appLockEnabled', value ? 'true' : 'false');
    };

    const handleAction = (title) => {
        if (title === 'Change Password') {
            navigation.navigate('ChangePassword');
        } else {
            Alert.alert(title, `${title} feature coming soon!`);
        }
    };

    const renderSettingRow = ({
        iconLib = 'Feather',
        iconName,
        title,
        subtitle,
        isSwitch = false,
        switchValue,
        onSwitchChange,
        isLast = false
    }) => (
        <TouchableOpacity
            style={[styles.settingRow, !isLast && styles.settingRowBorder]}
            onPress={() => !isSwitch && handleAction(title)}
            activeOpacity={isSwitch ? 1 : 0.7}
        >
            <View style={styles.iconContainer}>
                {iconLib === 'Feather' ? (
                    <Feather name={iconName} size={20} color="#374151" />
                ) : (
                    <MaterialCommunityIcons name={iconName} size={24} color="#374151" />
                )}
            </View>
            <View style={styles.textContainer}>
                <Text style={styles.settingTitle}>{title}</Text>
                {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
            </View>
            {isSwitch ? (
                <Switch
                    value={switchValue}
                    onValueChange={onSwitchChange}
                    trackColor={{ false: '#E5E7EB', true: '#10B981' }} // Changed from #1DA1F2 to Green
                    thumbColor="#FFFFFF"
                    style={{ transform: [{ scaleX: 0.9 }, { scaleY: 0.9 }] }}
                />
            ) : (
                <Feather name="chevron-right" size={20} color="#9CA3AF" />
            )}
        </TouchableOpacity>
    );

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Feather name="arrow-left" size={24} color="#111827" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Security & Privacy</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

                <Text style={styles.sectionHeader}>LOGIN & AUTHENTICATION</Text>
                <View style={styles.card}>
                    {renderSettingRow({
                        iconName: 'key',
                        title: 'Change Password',
                        subtitle: 'Last updated 3 months ago'
                    })}
                    {renderSettingRow({
                        iconName: 'smartphone',
                        title: 'Two-Factor Authentication',
                        subtitle: 'Recommended for extra security'
                    })}
                    {renderSettingRow({
                        iconLib: 'MaterialCommunityIcons',
                        iconName: 'fingerprint',
                        title: 'Biometric Login',
                        subtitle: 'Use Face ID or Touch ID',
                        isSwitch: true,
                        switchValue: biometricEnabled,
                        onSwitchChange: toggleBiometric,
                        isLast: true
                    })}
                </View>

                <Text style={styles.sectionHeader}>DATA & PRIVACY</Text>
                <View style={styles.card}>
                    {renderSettingRow({
                        iconName: 'lock',
                        title: 'App Lock',
                        subtitle: 'Require PIN to open app',
                        isSwitch: true,
                        switchValue: appLockEnabled,
                        onSwitchChange: toggleAppLock
                    })}
                    {renderSettingRow({
                        iconName: 'share-2',
                        title: 'Data Sharing',
                        subtitle: 'Manage third-party access',
                        isLast: true
                    })}
                </View>

                <TouchableOpacity style={styles.deleteButton} onPress={() => handleAction('Delete Account')}>
                    <Feather name="trash-2" size={18} color="#EF4444" style={styles.deleteIcon} />
                    <Text style={styles.deleteText}>Delete Account</Text>
                </TouchableOpacity>

            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F9FAFB', // Matches Profile Screen background
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingHorizontal: 24,
        paddingTop: 8,
        paddingBottom: 12,
        backgroundColor: '#F9FAFB',
    },
    backButton: {
        padding: 4,
        marginRight: 8,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
        alignSelf: 'center',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    sectionHeader: {
        fontSize: 11,
        fontWeight: '700',
        color: '#6B7280',
        letterSpacing: 0.5,
        marginBottom: 10,
        marginTop: 20,
        marginLeft: 4,
        textTransform: 'uppercase',
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        overflow: 'hidden',
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 16,
    },
    settingRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    iconContainer: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    textContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    settingTitle: {
        fontSize: 15,
        fontWeight: '500',
        color: '#111827',
        marginBottom: 3,
    },
    settingSubtitle: {
        fontSize: 12,
        color: '#6B7280',
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 30,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FEE2E2',
        borderRadius: 12,
        paddingVertical: 16,
    },
    deleteIcon: {
        marginRight: 8,
    },
    deleteText: {
        color: '#EF4444',
        fontSize: 15,
        fontWeight: '700',
    },
});

export default SecurityPrivacyScreen;
