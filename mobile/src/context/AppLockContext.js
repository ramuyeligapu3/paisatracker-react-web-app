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
    const appState = useRef(AppState.currentState);
    const backgroundTime = useRef(null);

    // Check biometric hardware on mount and lock on cold start
    useEffect(() => {
        const checkBiometrics = async () => {
            if (!user) return; // Only lock if there's an active session

            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            const biometricsEnabled = await SecureStore.getItemAsync('biometricsEnabled');

            const isAvailable = hasHardware && isEnrolled && biometricsEnabled === 'true';
            setBiometricAvailable(isAvailable);

            // Cold start lock: Lock immediately on app launch if enabled
            if (isAvailable && appState.current === 'active' && !backgroundTime.current) {
                setIsLocked(true);
            }
        };
        checkBiometrics();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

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

    // Listen for app going to background / foreground
    useEffect(() => {
        if (!user) return; // Only lock when user is logged in

        const subscription = AppState.addEventListener('change', async (nextState) => {
            const wasActive = appState.current === 'active';
            // ✅ Only treat true 'background' as a real background event.
            // 'inactive' is triggered by system dialogs (permission prompts, alerts,
            // incoming calls) — locking on 'inactive' causes the app to appear to
            // "go back" when SMS/notification permission dialogs appear.
            const isNowTrueBackground = nextState === 'background';
            const isNowActive = nextState === 'active';

            if (wasActive && isNowTrueBackground) {
                // App truly went to background — record time
                backgroundTime.current = Date.now();
            }

            if (isNowActive && appState.current === 'background') {
                // App came back from a REAL background (not just a dialog)
                const elapsed = backgroundTime.current
                    ? (Date.now() - backgroundTime.current) / 1000
                    : 0;

                if (elapsed >= LOCK_AFTER_SECONDS && biometricAvailable) {
                    setIsLocked(true);
                }
                backgroundTime.current = null;
            }

            appState.current = nextState;
        });

        return () => subscription.remove();
    }, [user, biometricAvailable, promptBiometric]);

    return (
        <AppLockContext.Provider value={{
            isLocked,
            unlock,
            promptBiometric,
            biometricAvailable,
            requirePassword,
            forcePasswordLogin
        }}>
            {children}
        </AppLockContext.Provider>
    );
};

export const useAppLock = () => useContext(AppLockContext);
