// src/screens/AppLockScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppLock } from '../context/AppLockContext';
import { useAuth } from '../context/AuthContext';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';

const AppLockScreen = () => {
    const { promptBiometric, forcePasswordLogin, isLocked } = useAppLock();
    // Start with the button hidden since the popup will cover the screen anyway
    const [showFingerprintButton, setShowFingerprintButton] = useState(false);

    // Auto-trigger the biometric prompt when the lock screen mounts
    useEffect(() => {
        if (isLocked) {
            triggerInitialPrompt();
        }
    }, [isLocked]);

    const triggerInitialPrompt = async () => {
        // Wait for the UI overlay to render
        await new Promise(resolve => setTimeout(resolve, 400));
        const success = await promptBiometric();

        // If prompt fails or is cancelled, show the manual fallback button
        if (!success) {
            setShowFingerprintButton(true);
        }
    };

    const handleManualPrompt = async () => {
        const success = await promptBiometric();
        if (!success) {
            setShowFingerprintButton(true);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

            <View style={styles.logoArea}>
                <MaterialCommunityIcons name="shield-lock" size={72} color={COLORS.primary} />
                <Text style={styles.appName}>
                    <Text style={{ color: COLORS.primary }}>Paisaa</Text>tracker
                </Text>
                <Text style={styles.tagline}>Your session is locked</Text>
            </View>

            <View style={styles.centerArea}>
                {showFingerprintButton && (
                    <>
                        <TouchableOpacity style={styles.fingerprintBtn} onPress={handleManualPrompt}>
                            <MaterialCommunityIcons name="fingerprint" size={64} color={COLORS.primary} />
                        </TouchableOpacity>
                        <Text style={styles.hint}>Tap to unlock with fingerprint</Text>
                    </>
                )}
            </View>

            <TouchableOpacity style={styles.logoutBtn} onPress={forcePasswordLogin}>
                <Text style={styles.logoutText}>Use Password</Text>
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 80,
        paddingHorizontal: SPACING.xl,
    },
    logoArea: {
        alignItems: 'center',
        gap: 12,
    },
    appName: {
        fontSize: 30,
        fontWeight: '900',
        color: COLORS.text,
        letterSpacing: -0.5,
    },
    tagline: {
        fontSize: 15,
        color: COLORS.textMuted,
        marginTop: 4,
    },
    centerArea: {
        alignItems: 'center',
        gap: 20,
        height: 160, // Give fixed height so UI doesn't jump when the button appears
    },
    fingerprintBtn: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: COLORS.primaryLight,
        borderWidth: 2,
        borderColor: COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hint: {
        fontSize: 15,
        color: COLORS.textMuted,
        textAlign: 'center',
    },
    logoutBtn: {
        paddingVertical: SPACING.md,
        paddingHorizontal: SPACING.lg,
    },
    logoutText: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontWeight: '600',
        textDecorationLine: 'underline',
    },
});

export default AppLockScreen;
