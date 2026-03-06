// src/screens/LoginScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, Image, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useAppLock } from '../context/AppLockContext';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import Button from '../components/Button';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

WebBrowser.maybeCompleteAuthSession();

const LoginScreen = ({ navigation }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const { login } = useAuth();
    const { unlock } = useAppLock();

    // Check biometric availability on mount and auto-prompt if previously enabled
    useEffect(() => {
        const checkAndPromptBiometrics = async () => {
            try {
                const hasHardware = await LocalAuthentication.hasHardwareAsync();
                const isEnrolled = await LocalAuthentication.isEnrolledAsync();
                const biometricsEnabled = await SecureStore.getItemAsync('biometricsEnabled');

                if (hasHardware && isEnrolled && biometricsEnabled === 'true') {
                    setBiometricAvailable(true);
                    // Auto-prompt after a short delay so the screen mounts first
                    setTimeout(() => handleBiometricLogin(), 500);
                }
            } catch (e) {
                console.log('[Biometric Check Error]:', e);
            }
        };
        checkAndPromptBiometrics();
    }, []);

    const handleBiometricLogin = async () => {
        try {
            const result = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Login with Fingerprint',
                cancelLabel: 'Use Password',
                disableDeviceFallback: false,
            });

            if (result.success) {
                setLoading(true);
                setError('');
                // Use the stored refresh token to get a new access token silently
                const refreshToken = await SecureStore.getItemAsync('refreshToken');
                if (!refreshToken) {
                    setError('Session expired. Please log in with your password.');
                    setLoading(false);
                    return;
                }
                const res = await api.post('/auth/refresh', {}, {
                    headers: { 'Cookie': `refreshToken=${refreshToken}` },
                });
                if (res.data.success) {
                    const { accessToken } = res.data.data;
                    const userId = await SecureStore.getItemAsync('userId');
                    const userRole = await SecureStore.getItemAsync('userRole');
                    await login(userId, accessToken, userRole, refreshToken);
                    unlock(); // Clear requirePassword state if they were on fallback login
                } else {
                    setError('Biometric login failed. Please use your password.');
                }
            }
        } catch (err) {
            console.log('[Biometric Login Error]:', err);
            setError('Biometric authentication failed. Please use your password.');
        } finally {
            setLoading(false);
        }
    };


    const handleLogin = async () => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email || !password) {
            setError('Please enter both email and password.');
            return;
        }

        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address.');
            return;
        }

        setError('');
        setLoading(true);
        try {
            const res = await api.post('/auth/login', { email, password });
            if (res.data.success) {
                const { userId, accessToken, role, refreshToken } = res.data.data;
                await login(userId, accessToken, role, refreshToken);
                unlock(); // Clear requirePassword state if they were on fallback login
            } else {
                setError(res.data.message || 'Login failed');
            }
        } catch (err) {
            console.log('[Login Error Details]:', err.response?.data || err);
            setError(err.response?.data?.message || err.message || 'Connection error');
        } finally {
            setLoading(false);
        }
    };

    const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
        clientId: '989458163007-mfmm9h1abhgngnh69k1drg6mk3aj66v7.apps.googleusercontent.com',
    });

    React.useEffect(() => {
        if (response?.type === 'success') {
            const { id_token } = response.params;
            handleGoogleBackendLogin(id_token);
        }
    }, [response]);

    const handleGoogleBackendLogin = async (idToken) => {
        setLoading(true);
        setError('');
        try {
            const res = await api.post('/auth/google', { credential: idToken });
            if (res.data.success) {
                const { userId, accessToken, role, refreshToken } = res.data.data;
                await login(userId, accessToken, role, refreshToken);
                unlock(); // Clear requirePassword state if they were on fallback login
            } else {
                setError(res.data.message || 'Google Login failed');
            }
        } catch (err) {
            console.error('Google Login Backend Error:', err);
            setError('Failed to connect to server via Google');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* New Design Logo Section */}
                    <View style={styles.headerSection}>
                        <Text style={styles.title}>
                            <Text style={{ color: '#2ABB8C' }}>Paisaa</Text>tracker
                        </Text>
                        <Text style={styles.subtitle}>Manage your finances seamlessly</Text>
                    </View>

                    <View style={styles.formSection}>
                        {error ? (
                            <View style={styles.errorBox}>
                                <Text style={styles.errorText}>{String(error)}</Text>
                            </View>
                        ) : null}

                        <Text style={styles.inputLabel}>Email or Phone Number</Text>
                        <View style={styles.inputWrapper}>
                            <MaterialIcons name="mail-outline" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.textInput}
                                placeholder="rahulkumar@example.com"
                                placeholderTextColor={COLORS.textMuted}
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />
                        </View>

                        <Text style={styles.inputLabel}>Password</Text>
                        <View style={styles.inputWrapper}>
                            <MaterialIcons name="lock-outline" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.textInput}
                                placeholder="••••••••••••"
                                placeholderTextColor={COLORS.textMuted}
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!showPassword}
                            />
                            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                                <MaterialIcons
                                    name={showPassword ? "visibility" : "visibility-off"}
                                    size={20}
                                    color={COLORS.textMuted}
                                    style={styles.eyeIcon}
                                />
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={styles.forgotPassContainer}
                            onPress={() => navigation.navigate('ForgotPassword')}
                        >
                            <Text style={styles.forgotPassText}>Forgot Password?</Text>
                        </TouchableOpacity>

                        <Button
                            title="Log In"
                            onPress={handleLogin}
                            loading={loading}
                            style={styles.loginBtn}
                            textStyle={styles.loginBtnText}
                        />

                        {biometricAvailable && (
                            <TouchableOpacity
                                style={styles.biometricButton}
                                onPress={handleBiometricLogin}
                                disabled={loading}
                            >
                                <MaterialCommunityIcons name="fingerprint" size={32} color="#2ABB8C" />
                                <Text style={styles.biometricText}>Use Fingerprint</Text>
                            </TouchableOpacity>
                        )}

                        <View style={styles.divider}>
                            <View style={styles.dividerLine} />
                            <Text style={styles.dividerText}>Or continue with</Text>
                            <View style={styles.dividerLine} />
                        </View>

                        <View style={styles.socialRow}>
                            <TouchableOpacity
                                style={styles.socialButton}
                                onPress={() => promptAsync()}
                                disabled={loading || !request}
                            >
                                <Image
                                    source={{ uri: 'https://cdn1.iconfinder.com/data/icons/google-s-logo/150/Google_Icons-09-512.png' }}
                                    style={styles.socialIcon}
                                />
                                <Text style={styles.socialButtonText}>Google</Text>
                            </TouchableOpacity>

                            <TouchableOpacity style={styles.socialButton}>
                                <MaterialIcons name="apple" size={24} color="black" style={styles.socialIcon} />
                                <Text style={styles.socialButtonText}>Apple</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>Don't have an account? </Text>
                            <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
                                <Text style={styles.signupLink}>Sign Up</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8F9FA', // Light off-white background from design
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 120,
        paddingBottom: 40,
    },
    headerSection: {
        alignItems: 'center',
        marginBottom: 40,
    },
    title: {
        fontSize: 34,
        fontWeight: '900',
        color: '#1E232C',
        marginBottom: 4,
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 15,
        color: COLORS.textMuted,
        fontWeight: '500',
        marginTop: 4,
    },
    formSection: {
        width: '100%',
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1E232C',
        marginBottom: 10,
        marginTop: 20,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        borderWidth: 1,
        borderColor: '#E8ECF4',
        borderRadius: 12,
        paddingHorizontal: 16,
        height: 56,
    },
    inputIcon: {
        marginRight: 12,
    },
    textInput: {
        flex: 1,
        fontSize: 15,
        color: '#1E232C',
        height: '100%',
    },
    eyeIcon: {
        marginLeft: 10,
    },
    forgotPassContainer: {
        alignSelf: 'flex-end',
        marginTop: 15,
        marginBottom: 30,
    },
    forgotPassText: {
        color: '#2ABB8C', // Teal color for links
        fontWeight: '600',
        fontSize: 14,
    },
    loginBtn: {
        backgroundColor: '#2ABB8C', // Updated to Brand Teal
        height: 56,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 2,
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
    },
    loginBtnText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 35,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: '#E8ECF4',
    },
    dividerText: {
        marginHorizontal: 15,
        color: COLORS.textMuted,
        fontSize: 14,
        fontWeight: '500',
    },
    socialRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 40,
    },
    socialButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'white',
        borderWidth: 1,
        borderColor: '#E8ECF4',
        borderRadius: 12,
        width: '48%',
        height: 56,
    },
    socialIcon: {
        width: 24,
        height: 24,
        marginRight: 10,
    },
    socialButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#1E232C',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerText: {
        color: COLORS.textMuted,
        fontSize: 15,
    },
    signupLink: {
        color: '#2ABB8C',
        fontSize: 15,
        fontWeight: 'bold',
    },
    errorBox: {
        backgroundColor: '#FFF5F5',
        padding: 15,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FED7D7',
        marginBottom: 10,
    },
    errorText: {
        color: COLORS.danger,
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
    },
    biometricButton: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 18,
        marginBottom: 4,
        paddingVertical: 12,
        flexDirection: 'row',
        gap: 10,
        backgroundColor: '#EFF9F5',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#C3EBDB',
    },
    biometricText: {
        color: '#2ABB8C',
        fontSize: 15,
        fontWeight: '600',
    },
});

export default LoginScreen;
