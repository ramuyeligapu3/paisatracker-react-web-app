// src/api/api.js
import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

const getBaseUrl = () => {
    // Priority: Production Render URL to bypass local network issues
    const url = 'https://paisaatracker.onrender.com';

    // For local dev, you can uncomment the below lines if your phone is on the same Wi-Fi
    // const debuggerHost = Constants.expoConfig?.hostUri || '';
    // const localhost = debuggerHost.split(':')[0];
    // if (localhost) return `http://${localhost}:8000`;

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
