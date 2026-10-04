// src/context/AppLockContext.js
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from './AuthContext';

const AppLockContext = createContext();

// How many seconds in background before locking (0 = lock immediately)
const LOCK_AFTER_SECONDS = 30;

export const AppLockProvider = ({ children }) => {
    const { user } = useAuth();
    const [isLocked, setIsLocked] = useState(false);
    const [requirePassword, setRequirePassword] = useState(false);
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const [appLockEnabled, setAppLockEnabled] = useState(true);
    const [lockTimeoutSeconds, setLockTimeoutSeconds] = useState(300); // 5 minutes default
    const appState = useRef(AppState.currentState);
    const backgroundTime = useRef(null);
    const initialColdStartChecked = useRef(false);

    // Refresh lock settings from SecureStore
    const loadLockSettings = useCallback(async () => {
        try {
            const bioStatus = await SecureStore.getItemAsync('biometricsEnabled');
            const lockStatus = await SecureStore.getItemAsync('appLockEnabled');
            const timeoutStatus = await SecureStore.getItemAsync('appLockTimeout');

            const isLockOn = lockStatus !== 'false';
            setAppLockEnabled(isLockOn);

            if (timeoutStatus) {
                const parsed = parseInt(timeoutStatus, 10);
                if (!isNaN(parsed)) setLockTimeoutSeconds(parsed);
            }

            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            const bioAvailable = hasHardware && isEnrolled && bioStatus === 'true';
            setBiometricAvailable(bioAvailable);

            return { isLockOn, bioAvailable };
        } catch (e) {
            console.log('[AppLock] Failed to load lock settings:', e);
            return { isLockOn: true, bioAvailable: false };
        }
    }, []);

    // Check biometrics and initial cold-start lock status
    useEffect(() => {
        const checkBiometrics = async () => {
            if (!user) return; // Only lock if there's an active session

            const { isLockOn, bioAvailable } = await loadLockSettings();

            // Cold start lock: Only lock once on initial application startup if app lock is enabled
            if (isLockOn && !initialColdStartChecked.current) {
                initialColdStartChecked.current = true;
                setIsLocked(true);
            }
        };
        checkBiometrics();
    }, [user, loadLockSettings]);

    const unlock = useCallback(() => {
        setIsLocked(false);
        setRequirePassword(false);
    }, []);

    const forcePasswordLogin = useCallback(() => {
        setRequirePassword(true);
        setIsLocked(false); // Hide the lock screen overlay, let App.js show LoginScreen
    }, []);

    const promptBiometric = useCallback(async () => {
        try {
            const result = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Unlock Paisa Tracker',
                cancelLabel: 'Cancel',
                disableDeviceFallback: false,
            });
            if (result.success) {
                unlock();
                return true;
            }
            return false;
        } catch (e) {
            console.log('[AppLock] Biometric error:', e);
            return false;
        }
    }, [unlock]);

    // Update lock timeout dynamically
    const updateLockTimeout = useCallback(async (seconds) => {
        setLockTimeoutSeconds(seconds);
        await SecureStore.setItemAsync('appLockTimeout', String(seconds));
    }, []);

    // Listen for app going to background / foreground
    useEffect(() => {
        if (!user) return; // Only lock when user is logged in

        const subscription = AppState.addEventListener('change', async (nextState) => {
            const wasActive = appState.current === 'active';
            const isNowTrueBackground = nextState === 'background';
            const isNowActive = nextState === 'active';

            if (wasActive && isNowTrueBackground) {
                // App truly went to background — record time
                backgroundTime.current = Date.now();
            }

            if (isNowActive && appState.current === 'background') {
                // Refresh lock status from SecureStore in case user changed settings
                const lockStatus = await SecureStore.getItemAsync('appLockEnabled');
                const isLockOn = lockStatus !== 'false';

                const elapsed = backgroundTime.current
                    ? (Date.now() - backgroundTime.current) / 1000
                    : 0;

                if (isLockOn && elapsed >= lockTimeoutSeconds) {
                    setIsLocked(true);
                }
                backgroundTime.current = null;
            }

            appState.current = nextState;
        });

        return () => subscription.remove();
    }, [user, lockTimeoutSeconds]);

    return (
        <AppLockContext.Provider value={{
            isLocked,
            unlock,
            promptBiometric,
            biometricAvailable,
            requirePassword,
            forcePasswordLogin,
            appLockEnabled,
            lockTimeoutSeconds,
            updateLockTimeout,
            loadLockSettings
        }}>
            {children}
        </AppLockContext.Provider>
    );
};

export const useAppLock = () => useContext(AppLockContext);
