// src/screens/LoginScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ScrollView, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import Input from '../components/Input';
import Button from '../components/Button';
import { MaterialIcons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

const LoginScreen = ({ navigation }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { login } = useAuth();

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
                const { userId, accessToken, role } = res.data.data;
                await login(userId, accessToken, role);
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
                behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
                style={{ flex: 1 }}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Premium Hero Section */}
                    <View style={styles.heroSection}>
                        <View style={styles.logoContainer}>
                            <MaterialIcons name="account-balance-wallet" size={48} color="#D4AF37" />
                        </View>
                        <Text style={styles.heroTitle}>Paisaatracker</Text>
                        <Text style={styles.heroSubtitle}>Welcome back to your Zen space.</Text>
                        <View style={styles.proBadgeContainer}>
                            <MaterialIcons name="workspace-premium" size={12} color="#D4AF37" />
                            <Text style={styles.proBadgeText}>PRO</Text>
                        </View>
                    </View>

                    <View style={styles.formContainer}>
                        <View style={styles.formCard}>
                            {error ? (
                                <View style={styles.errorContainer}>
                                    <Text style={styles.errorText}>{String(error)}</Text>
                                </View>
                            ) : null}

                            <Input
                                placeholder="Email Address"
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />

                            <Input
                                placeholder="Password"
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry
                            />

                            <Button
                                title="Sign In"
                                onPress={handleLogin}
                                loading={loading}
                                style={styles.signInBtn}
                            />

                            <TouchableOpacity
                                style={styles.forgotPassBelow}
                                onPress={() => navigation.navigate('ForgotPassword')}
                            >
                                <Text style={styles.forgotPassText}>Forgot Password?</Text>
                            </TouchableOpacity>

                            <View style={styles.divider}>
                                <View style={styles.dividerLine} />
                                <Text style={styles.dividerText}>OR</Text>
                                <View style={styles.dividerLine} />
                            </View>

                            <TouchableOpacity
                                style={styles.googleButton}
                                onPress={() => promptAsync()}
                                disabled={loading || !request}
                            >
                                <Image
                                    source={{ uri: 'https://cdn1.iconfinder.com/data/icons/google-s-logo/150/Google_Icons-09-512.png' }}
                                    style={styles.googleIcon}
                                />
                                <Text style={styles.googleButtonText}>Continue with Google</Text>
                            </TouchableOpacity>

                            <View style={styles.footer}>
                                <Text style={styles.footerText}>New here? </Text>
                                <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
                                    <Text style={styles.signupLink}>Create Account</Text>
                                </TouchableOpacity>
                            </View>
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
        backgroundColor: COLORS.background,
    },
    scrollContent: {
        paddingBottom: SPACING.xl,
        flexGrow: 1,
    },
    heroSection: {
        alignItems: 'center',
        paddingTop: SPACING.xxl,
        paddingBottom: SPACING.xxl * 1.5,
        backgroundColor: '#1A362B', // Premium dark green
        borderBottomLeftRadius: 40,
        borderBottomRightRadius: 40,
        elevation: 10,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 15,
        marginBottom: SPACING.xl,
        width: '100%',
    },
    logoContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(212, 175, 55, 0.15)', // Gold tint
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.md,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    heroTitle: {
        fontSize: 38,
        fontWeight: '900',
        color: 'white',
        letterSpacing: -1,
        marginBottom: 8,
    },
    heroSubtitle: {
        fontSize: 16,
        color: 'rgba(255,255,255,0.7)',
        fontWeight: '500',
        textAlign: 'center',
        paddingHorizontal: SPACING.md,
        marginBottom: SPACING.lg,
    },
    proBadgeContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 175, 55, 0.15)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    proBadgeText: {
        color: '#D4AF37',
        fontSize: 12,
        fontWeight: '900',
        marginLeft: 6,
        letterSpacing: 1,
    },
    formContainer: {
        width: '100%',
        paddingHorizontal: SPACING.md,
        marginTop: -SPACING.xxl, // Pulls the form up over the header background
    },
    formCard: {
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.xl,
        elevation: 8,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
    },
    errorContainer: {
        backgroundColor: '#FFF5F5',
        padding: SPACING.md,
        borderRadius: BORDER_RADIUS.lg || 12,
        marginBottom: SPACING.lg,
        borderWidth: 1,
        borderColor: '#FED7D7',
        flexDirection: 'row',
        alignItems: 'center',
    },
    errorText: {
        color: COLORS.danger,
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
    },
    forgotPassBelow: {
        alignSelf: 'center',
        marginTop: SPACING.lg,
        padding: 4,
    },
    forgotPassText: {
        color: COLORS.primary,
        fontSize: 15,
        fontWeight: 'bold',
    },
    signInBtn: {
        height: 58,
        borderRadius: BORDER_RADIUS.lg || 12,
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: SPACING.xl,
        paddingBottom: SPACING.xl,
    },
    footerText: {
        color: COLORS.textMuted,
        fontSize: 16,
    },
    signupLink: {
        color: COLORS.primary,
        fontSize: 16,
        fontWeight: '800',
    },
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 24,
    },
    dividerLine: {
        flex: 1,
        height: 1.5,
        backgroundColor: COLORS.border,
        opacity: 0.5,
    },
    dividerText: {
        marginHorizontal: 16,
        color: COLORS.textMuted,
        fontWeight: '700',
        fontSize: 13,
        letterSpacing: 1,
    },
    googleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.card,
        borderWidth: 1.5,
        borderColor: COLORS.border,
        borderRadius: BORDER_RADIUS.lg || 12,
        height: 58,
        elevation: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
    },
    googleIcon: {
        width: 24,
        height: 24,
        marginRight: 12,
    },
    googleButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: COLORS.text,
    },
});

export default LoginScreen;
