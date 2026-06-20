// src/context/AuthContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import api, { setLogoutCallback } from '../api/api';
import { setupFcm } from '../utils/notifications';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [role, setRole] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        const loadAuthData = async () => {
            try {
                const storedUser = await SecureStore.getItemAsync('userId');
                const storedRole = await SecureStore.getItemAsync('userRole');

                if (isMounted) {
                    if (storedUser && storedUser !== 'null' && storedUser !== 'false') {
                        setUser(storedUser);
                    }
                    if (storedRole && storedRole !== 'null' && storedRole !== 'false') {
                        setRole(storedRole);
                    }
                }
            } catch (e) {
                console.log('[AuthContext] Load Error:', e);
            } finally {
                if (isMounted) setLoading(false);
            }
        };
        loadAuthData();
        return () => { isMounted = false; };
    }, []);

    const login = async (userId, token, userRole = 'user', refreshToken = null) => {
        // First save everything to SecureStore
        await SecureStore.setItemAsync('userId', String(userId));
        await SecureStore.setItemAsync('accessToken', String(token));
        await SecureStore.setItemAsync('userRole', String(userRole));
        if (refreshToken) {
            await SecureStore.setItemAsync('refreshToken', String(refreshToken));
        }
        // Enable biometric login for future sessions ONLY if they haven't disabled it
        const currentBioSetting = await SecureStore.getItemAsync('biometricsEnabled');
        if (currentBioSetting === null) {
            await SecureStore.setItemAsync('biometricsEnabled', 'true');
        }

        // ONLY update state after SecureStore is ready
        // This prevents App.js from redirecting before the token is available to headers
        setUser(String(userId));
        setRole(String(userRole));
    };

    const logout = useCallback(async () => {
        console.log('[AuthContext] Logout triggered. Clearing session...');
        setUser(null);
        setRole(null);
        // Only clear the short-lived access token — keep refreshToken, userId,
        // userRole, and biometricsEnabled so fingerprint login still works
        await SecureStore.deleteItemAsync('accessToken');
    }, []);

    useEffect(() => {
        setLogoutCallback(logout);
    }, [logout]);

    useEffect(() => {
        let unsubscribe = null;
        if (user) {
            setupFcm().then(cleanup => {
                unsubscribe = cleanup;
            }).catch(err => {
                console.error('[Notification] setupFcm error:', err);
            });
        }
        return () => {
            if (unsubscribe) {
                unsubscribe();
            }
        };
    }, [user]);

    return (
        <AuthContext.Provider value={{ user, role, loading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
