// src/screens/SignupScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
    const [showPassword, setShowPassword] = useState(false);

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
                <Ionicons name="chevron-back" size={28} color="#1E232C" />
            </TouchableOpacity>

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
                        <Text style={styles.sectionTitle}>Create Account</Text>
                        <Text style={styles.subtitle}>Start your financial journey with us</Text>
                    </View>

                    <View style={styles.formSection}>
                        {error ? (
                            <View style={styles.errorBox}>
                                <Text style={styles.errorText}>{String(error)}</Text>
                            </View>
                        ) : null}

                        {/* Full Name Input */}
                        <View style={styles.inputWrapper}>
                            <MaterialIcons name="person-outline" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.textInput}
                                placeholder="Full Name"
                                placeholderTextColor={COLORS.textMuted}
                                value={displayName}
                                onChangeText={setDisplayName}
                            />
                        </View>

                        {/* Email Input */}
                        <View style={[styles.inputWrapper, { marginTop: 15 }]}>
                            <MaterialIcons name="mail-outline" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.textInput}
                                placeholder="Email Address"
                                placeholderTextColor={COLORS.textMuted}
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />
                        </View>

                        <View style={[styles.inputWrapper, { marginTop: 15 }]}>
                            <MaterialIcons name="lock-outline" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.textInput}
                                placeholder="Password"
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

                        <Button
                            title="Sign Up"
                            onPress={handleSignup}
                            loading={loading}
                            style={styles.signupBtn}
                            textStyle={styles.signupBtnText}
                        />

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>Already have an account? </Text>
                            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                                <Text style={styles.loginLink}>Sign In</Text>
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
        backgroundColor: '#F8F9FA', // Consistent background
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 100, // Slightly less than Login to accommodate 3 fields
        paddingBottom: 40,
    },
    backButton: {
        position: 'absolute',
        top: Platform.OS === 'ios' ? 50 : 20,
        left: 20,
        zIndex: 10,
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'white',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E8ECF4',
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
    sectionTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#1E232C',
        marginTop: 8,
    },
    subtitle: {
        fontSize: 15,
        color: COLORS.textMuted,
        fontWeight: '500',
        textAlign: 'center',
        marginTop: 4,
    },
    formSection: {
        width: '100%',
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
    signupBtn: {
        backgroundColor: '#2ABB8C', // Brand Teal
        height: 56,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 2,
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        marginTop: 30,
    },
    signupBtnText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 30,
    },
    footerText: {
        color: COLORS.textMuted,
        fontSize: 15,
    },
    loginLink: {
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
});

export default SignupScreen;
