import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity, Dimensions, Platform, StatusBar, DeviceEventEmitter } from 'react-native';
import { setForegroundNotificationCallback } from '../utils/notifications';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../theme/theme';

const NotificationContext = createContext();

const BANNER_HEIGHT = 80;
const { width } = Dimensions.get('window');

export const NotificationProvider = ({ children }) => {
    const [bannerState, setBannerState] = useState({ visible: false, title: '', body: '', type: 'general' });
    const slideAnim = useRef(new Animated.Value(-BANNER_HEIGHT - 120)).current;
    const timeoutRef = useRef(null);

    const showBanner = (title, body, type = 'general') => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }

        setBannerState({ visible: true, title, body, type });

        // Slide down animation
        Animated.spring(slideAnim, {
            toValue: Platform.OS === 'ios' ? 60 : 30 + (StatusBar.currentHeight || 0),
            useNativeDriver: true,
            tension: 45,
            friction: 8,
        }).start();

        // Auto dismiss after 5 seconds to give user time to read
        timeoutRef.current = setTimeout(() => {
            dismissBanner();
        }, 5000);
    };

    const dismissBanner = () => {
        Animated.timing(slideAnim, {
            toValue: -BANNER_HEIGHT - 120,
            duration: 250,
            useNativeDriver: true,
        }).start(() => {
            setBannerState({ visible: false, title: '', body: '', type: 'general' });
        });
    };

    // Register callback to the FCM notification handler
    useEffect(() => {
        setForegroundNotificationCallback(({ title, body, data }) => {
            // Check data type if provided by backend payload to style appropriately
            const type = data?.type || 'general';
            showBanner(title || 'PaisaTracker Update', body || '', type);
            
            // Emit local event to update dashboard unread count and Notification screen list
            DeviceEventEmitter.emit('refresh_notifications');
        });

        return () => {
            setForegroundNotificationCallback(null);
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
        };
    }, []);

    // Get color theme based on the notification type
    const getNotificationColor = (type) => {
        switch (type) {
            case 'transaction':
                return { primary: '#2ABB8C', bg: '#E6F8F0', icon: 'swap-horizontal' };
            case 'budget':
                return { primary: '#FF8A33', bg: '#FFF0E6', icon: 'alert-decagram-outline' };
            case 'system':
                return { primary: '#3366FF', bg: '#E6EEFF', icon: 'cog-outline' };
            default:
                return { primary: '#2ABB8C', bg: '#E6F8F0', icon: 'bell-ring-outline' };
        }
    };

    const theme = getNotificationColor(bannerState.type);

    return (
        <NotificationContext.Provider value={{ showBanner, dismissBanner }}>
            {children}

            {/* Premium, Modern In-App Slide-Down Notification Toast */}
            {bannerState.visible && (
                <Animated.View style={[styles.bannerContainer, { transform: [{ translateY: slideAnim }] }]}>
                    <TouchableOpacity 
                        style={styles.bannerContent} 
                        activeOpacity={0.95} 
                        onPress={dismissBanner}
                    >
                        {/* Dynamic left indicator strip to match design system */}
                        <View style={[styles.indicatorStrip, { backgroundColor: theme.primary }]} />
                        
                        <View style={[styles.iconContainer, { backgroundColor: theme.bg }]}>
                            <MaterialCommunityIcons name={theme.icon} size={22} color={theme.primary} />
                        </View>
                        
                        <View style={styles.textContainer}>
                            <Text style={styles.titleText} numberOfLines={1}>{bannerState.title}</Text>
                            <Text style={styles.bodyText} numberOfLines={2}>{bannerState.body}</Text>
                        </View>
                        
                        <TouchableOpacity style={styles.closeButton} onPress={dismissBanner} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <MaterialCommunityIcons name="close" size={16} color="#8E8E93" />
                        </TouchableOpacity>
                    </TouchableOpacity>
                </Animated.View>
            )}
        </NotificationContext.Provider>
    );
};

export const useNotification = () => useContext(NotificationContext);

const styles = StyleSheet.create({
    bannerContainer: {
        position: 'absolute',
        top: 0,
        left: 16,
        right: 16,
        zIndex: 999999, // Floating on top of everything
        elevation: 12,
    },
    bannerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF', // Clean white background matching app cards
        borderRadius: 16,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: 'rgba(0, 0, 0, 0.05)',
        overflow: 'hidden',
        position: 'relative',
        shadowColor: '#1E232C',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 16,
        elevation: 8,
    },
    indicatorStrip: {
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        width: 4,
    },
    iconContainer: {
        marginRight: 12,
        marginLeft: 4,
        padding: 8,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    textContainer: {
        flex: 1,
        marginRight: 8,
    },
    titleText: {
        color: '#1E232C', // Dark title matching theme
        fontWeight: '700',
        fontSize: 14,
        marginBottom: 2,
    },
    bodyText: {
        color: '#657786', // Muted text for description
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '500',
    },
    closeButton: {
        padding: 4,
        borderRadius: 8,
        backgroundColor: '#F5F5F7',
    },
});
