// src/api/api.js
import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const getBaseUrl = () => {
    const USE_PRODUCTION = true; // Set to true for production server (https://paisaatracker.onrender.com)

    if (USE_PRODUCTION) {
        const url = 'https://paisaatracker.onrender.com';
        console.log('[API] Target Base URL (Production):', url);
        return url;
    }

    // 🌍 LOCAL DEV MODE — Connect to Local Backend
    // - Set USE_EMULATOR = true if you are testing on an Emulator/Simulator (bypasses firewall/network rules)
    // - Set USE_EMULATOR = false if you are testing on a physical phone connected to the same Wi-Fi
    const USE_EMULATOR = false;
    const USE_TUNNEL = true; // Set to true to use localtunnel (bypasses IP changes and avoids rebuilds!)

    if (USE_TUNNEL) {
        const url = 'https://paisatracker-api-test.loca.lt';
        console.log('[API] Target Base URL (Tunnel):', url);
        return url;
    }

    let localIp = '10.205.237.198'; // Default fallback to the computer's Hotspot IP address for physical device builds

    if (!USE_EMULATOR) {
        const hostUri = Constants.expoConfig?.hostUri;
        if (hostUri) {
            localIp = hostUri.split(':')[0];
        }
    } else if (Platform.OS === 'ios') {
        localIp = 'localhost'; // Default loopback for iOS Simulator
    }

    const url = `http://${localIp}:8000`;
    console.log('[API] Target Base URL:', url);
    return url;
};

const clearSession = async () => {
    await SecureStore.deleteItemAsync('userId');
    await SecureStore.deleteItemAsync('accessToken');
    await SecureStore.deleteItemAsync('refreshToken');
    await SecureStore.deleteItemAsync('userRole');

    if (logoutCallback) {
        logoutCallback();
    } else {
        console.warn('[API Interceptor] ALERT: logoutCallback not registered yet!');
    }
};

let logoutCallback = null;

export const setLogoutCallback = (callback) => {
    logoutCallback = callback;
};

const api = axios.create({
    baseURL: getBaseUrl(),
    timeout: 30000, // Increased to 30s to handle Render cold starts
});

api.interceptors.request.use(async (config) => {
    const token = await SecureStore.getItemAsync('accessToken');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    // Bypass warning pages for tunneling services
    config.headers['Bypass-Tunnel-Reminder'] = 'true';
    config.headers['ngrok-skip-browser-warning'] = 'true';
    config.headers['serveo-skip-browser-warning'] = 'true';
    return config;
});

// Lock for handling concurrent token refreshes
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
    failedQueue.forEach(prom => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

// Response interceptor for automatic token refresh
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        // If error is 401 and we haven't retried yet
        if (error.response?.status === 401 && !originalRequest._retry) {

            if (isRefreshing) {
                // If a refresh is already in progress, queue this request
                return new Promise(function (resolve, reject) {
                    failedQueue.push({ resolve, reject });
                })
                    .then(token => {
                        originalRequest.headers.Authorization = 'Bearer ' + token;
                        return api(originalRequest);
                    })
                    .catch(err => {
                        return Promise.reject(err);
                    });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const refreshToken = await SecureStore.getItemAsync('refreshToken');
                if (!refreshToken) {
                    isRefreshing = false;
                    console.log('[API Interceptor] No refresh token found. Triggering logout...');
                    await clearSession();
                    return Promise.reject(error);
                }

                // Attempt to refresh the token using Native cookie workaround
                const res = await axios.post(`${api.defaults.baseURL}/auth/refresh`, {}, {
                    headers: {
                        'Cookie': `refreshToken=${refreshToken}`
                    }
                });

                if (res.data.success) {
                    const { accessToken } = res.data.data;
                    await SecureStore.setItemAsync('accessToken', accessToken);

                    // Process all queued requests with the new token
                    processQueue(null, accessToken);

                    // Update the original request header and retry
                    originalRequest.headers.Authorization = `Bearer ${accessToken}`;
                    return api(originalRequest);
                }
            } catch (refreshError) {
                // Reject all queued requests
                processQueue(refreshError, null);

                console.log('[API Interceptor] Refresh Failed:', refreshError.response?.data || refreshError.message);

                // Refresh failed (token expired), clear everything
                await clearSession();

                console.log('[API Interceptor] Session Expired. Triggering logout callback...');
                // clearSession already handles triggering the callback
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

export default api;
