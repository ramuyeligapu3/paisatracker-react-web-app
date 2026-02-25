// src/screens/SignupScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity, SafeAreaView } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import api from '../api/api';
import Button from '../components/Button';
import Input from '../components/Input';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';

const SignupScreen = ({ navigation }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSignup = async () => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!displayName || displayName.trim().length < 2) {
            setError('Please enter a valid full name.');
            return;
        }

        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address.');
            return;
        }

        if (!password || password.length < 6) {
            setError('Password must be at least 6 characters long.');
            return;
        }

        setLoading(true);
        setError('');
        try {
            const res = await api.post('/auth/signup', {
                email,
                password,
                display_name: displayName
            });
            if (res.data.success) {
                navigation.navigate('Login');
            } else {
                setError(res.data.message || 'Registration failed');
            }
        } catch (err) {
            console.log('[Signup Error]:', err.response?.data || err);
            setError(err.response?.data?.message || 'Connection error');
        } finally {
            setLoading(false);
        }
    };
    return (
        <SafeAreaView style={styles.container}>
            <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
            >
                <Ionicons name="arrow-back-outline" size={24} color={COLORS.primary} />
            </TouchableOpacity>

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
                            <MaterialIcons name="person-add" size={48} color="#D4AF37" />
                        </View>
                        <Text style={styles.heroTitle}>Join Us</Text>
                        <Text style={styles.heroSubtitle}>Start your financial zen journey</Text>
                    </View>

                    <View style={styles.formContainer}>
                        <View style={styles.formCard}>
                            <Input
                                placeholder="Full Name"
                                value={displayName}
                                onChangeText={setDisplayName}
                            />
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
                                secureTextEntry={true}
                            />

                            {error ? (
                                <View style={styles.errorContainer}>
                                    <Text style={styles.errorText}>{String(error)}</Text>
                                </View>
                            ) : null}

                            <Button
                                title="Create Account"
                                onPress={handleSignup}
                                loading={loading}
                                style={styles.signupBtn}
                            />

                            <View style={styles.footer}>
                                <Text style={styles.footerText}>Already have an account? </Text>
                                <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                                    <Text style={styles.loginText}>Sign In</Text>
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
        paddingTop: SPACING.xxl * 1.5,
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
    backButton: {
        position: 'absolute',
        top: SPACING.xl,
        left: SPACING.sm,
        zIndex: 10,
        padding: SPACING.md,
        width: 50,
        height: 50,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 25,
        backgroundColor: 'rgba(255,255,255,0.1)',
    },
    signupBtn: {
        marginTop: SPACING.md,
    },
    errorContainer: {
        backgroundColor: '#FFF5F5',
        padding: SPACING.md,
        borderRadius: BORDER_RADIUS.lg || 12,
        marginBottom: SPACING.lg,
        borderWidth: 1,
        borderColor: '#FED7D7',
    },
    errorText: {
        color: COLORS.danger,
        textAlign: 'center',
        fontSize: 14,
        fontWeight: '600',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: SPACING.xl,
        paddingBottom: SPACING.xl,
    },
    footerText: {
        color: COLORS.textMuted,
        fontSize: 15,
    },
    loginText: {
        color: COLORS.primary,
        fontSize: 15,
        fontWeight: 'bold',
    },
});

export default SignupScreen;
