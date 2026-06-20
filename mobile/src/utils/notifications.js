import { Platform, Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import api from '../api/api';

let messaging = null;
try {
    messaging = require('@react-native-firebase/messaging').default;
} catch (error) {
    console.warn(
        '[Notification] WARNING: React Native Firebase messaging module not available. ' +
        'Push notifications are disabled in Expo Go. Run "npm run android" or "npm run ios" ' +
        'to build a native development client that supports push notifications.'
    );
}

const SECURE_STORE_FCM_TOKEN_KEY = 'last_registered_fcm_token';

let foregroundNotificationCallback = null;

export const setForegroundNotificationCallback = (callback) => {
    foregroundNotificationCallback = callback;
};

/**
 * Request notification permissions from the user
 */
export async function requestUserPermission() {
    if (!messaging) {
        console.warn('[Notification] messaging module not loaded. Skipping permission request.');
        return false;
    }
    try {
        const authStatus = await messaging().requestPermission();
        const enabled =
            authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
            authStatus === messaging.AuthorizationStatus.PROVISIONAL;
        
        console.log('[Notification] Permission status:', authStatus);
        return enabled;
    } catch (error) {
        console.error('[Notification] Permission request failed:', error);
        return false;
    }
}

/**
 * Fetch the FCM registration token for this device
 */
export async function getFcmToken() {
    if (!messaging) {
        console.warn('[Notification] messaging module not loaded. Skipping FCM token retrieval.');
        return null;
    }
    try {
        // If on iOS, ensure APNs token is registered first before getting FCM token
        if (Platform.OS === 'ios' && !messaging().isDeviceRegisteredForRemoteMessages) {
            await messaging().registerDeviceForRemoteMessages();
        }
        
        const token = await messaging().getToken();
        return token || null;
    } catch (error) {
        console.error('[Notification] Error fetching FCM token:', error);
        return null;
    }
}

/**
 * Register the token with the FastAPI backend database (with caching check)
 */
export async function registerTokenWithBackend(token, force = false) {
    if (!token) return false;
    
    try {
        // Production optimization: Check if token is already registered to avoid redundant API calls
        const cachedToken = await SecureStore.getItemAsync(SECURE_STORE_FCM_TOKEN_KEY);
        if (cachedToken === token && !force) {
            console.log('[Notification] FCM token matches cached token. Skipping backend registration.');
            return true;
        }

        console.log('[Notification] Registering new token with backend...');
        const res = await api.post('/auth/register-fcm-token', { token });
        
        if (res.data && res.data.success) {
            await SecureStore.setItemAsync(SECURE_STORE_FCM_TOKEN_KEY, token);
            console.log('[Notification] Token registered and cached successfully.');
            return true;
        }
        return false;
    } catch (error) {
        console.error('[Notification] Failed to register token with backend:', error);
        return false;
    }
}

/**
 * Unregister the token from the FastAPI backend database
 */
export async function unregisterTokenFromBackend() {
    try {
        const cachedToken = await SecureStore.getItemAsync(SECURE_STORE_FCM_TOKEN_KEY);
        if (!cachedToken) {
            console.log('[Notification] No cached token found to unregister.');
            return true;
        }

        console.log('[Notification] Unregistering token from backend...');
        const res = await api.post('/auth/unregister-fcm-token', { token: cachedToken });
        
        if (res.data && res.data.success) {
            await SecureStore.deleteItemAsync(SECURE_STORE_FCM_TOKEN_KEY);
            console.log('[Notification] Token unregistered successfully.');
            return true;
        }
        return false;
    } catch (error) {
        console.error('[Notification] Failed to unregister token from backend:', error);
        return false;
    }
}

/**
 * Setup and initialize FCM listeners and registration
 */
export async function setupFcm() {
    if (!messaging) {
        console.warn('[Notification] messaging module not loaded. Skipping FCM initialization.');
        return null;
    }
    try {
        // 1. Request Permission
        const hasPermission = await requestUserPermission();
        if (!hasPermission) {
            console.log('[Notification] Notifications permission not granted.');
            return null;
        }

        // 2. Fetch and register token
        const token = await getFcmToken();
        if (token) {
            await registerTokenWithBackend(token);
        }

        // 3. Token Refresh Listener
        const unsubscribeOnTokenRefresh = messaging().onTokenRefresh(async (newToken) => {
            console.log('[Notification] FCM Token refreshed. Syncing with backend...');
            await registerTokenWithBackend(newToken, true);
        });

        // 4. Foreground message handler
        const unsubscribeOnMessage = messaging().onMessage(async (remoteMessage) => {
            console.log('[Notification] Foreground message received:', remoteMessage);
            const { title, body } = remoteMessage.notification || {};
            if (foregroundNotificationCallback) {
                foregroundNotificationCallback({ title, body, data: remoteMessage.data });
            } else if (title || body) {
                // Fallback: Customize foreground notifications
                Alert.alert(
                    title || 'PaisaTracker Alert',
                    body || '',
                    [{ text: 'OK', onPress: () => console.log('Notification Alert Closed') }]
                );
            }
        });

        // 5. Background / Notification click handler
        const unsubscribeOnNotificationOpened = messaging().onNotificationOpenedApp((remoteMessage) => {
            console.log('[Notification] App opened from background by user clicking notification:', remoteMessage);
            // Here you would navigate to the specific transaction/budget screen based on data payload
        });

        // 6. Initial notification check (app opened from quit state)
        messaging()
            .getInitialNotification()
            .then((remoteMessage) => {
                if (remoteMessage) {
                    console.log('[Notification] App launched from quit state by user clicking notification:', remoteMessage);
                }
            });

        // Return a cleanup function to unsubscribe listeners on unmount
        return () => {
            console.log('[Notification] Cleaning up FCM listeners...');
            unsubscribeOnTokenRefresh();
            unsubscribeOnMessage();
            unsubscribeOnNotificationOpened();
        };
    } catch (error) {
        console.error('[Notification] Error during setupFcm:', error);
        return null;
    }
}
