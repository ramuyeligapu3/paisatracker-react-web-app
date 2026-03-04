// src/screens/ForgotPasswordScreen.js
import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import Input from '../components/Input';
import Button from '../components/Button';

const ForgotPasswordScreen = ({ navigation }) => {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const handleResetPassword = () => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email) {
            setError('Email address is required');
            return;
        }

        if (!emailRegex.test(email)) {
            setError('Enter a valid email address');
            return;
        }

        setError(null);
        setLoading(true);
        // Simulate API call
        setTimeout(() => {
            setLoading(false);
            Alert.alert(
                'Email Sent',
                'If an account exists with this email, you will receive password reset instructions.',
                [{ text: 'OK', onPress: () => navigation.navigate('Login') }]
            );
        }, 1500);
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
                        <Text style={styles.sectionTitle}>Recover Access</Text>
                        <Text style={styles.subtitle}>Enter your email to receive reset instructions</Text>
                    </View>

                    <View style={styles.formSection}>
                        {error ? (
                            <View style={styles.errorBox}>
                                <Text style={styles.errorText}>{String(error)}</Text>
                            </View>
                        ) : null}

                        <View style={styles.inputWrapper}>
                            <MaterialIcons name="mail-outline" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.textInput}
                                placeholder="Email Address"
                                placeholderTextColor={COLORS.textMuted}
                                value={email}
                                onChangeText={(v) => {
                                    setEmail(v);
                                    if (error) setError(null);
                                }}
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />
                        </View>

                        <Button
                            title="Send Reset Link"
                            onPress={handleResetPassword}
                            loading={loading}
                            style={styles.actionBtn}
                            textStyle={styles.actionBtnText}
                        />

                        <TouchableOpacity
                            style={styles.footer}
                            onPress={() => navigation.navigate('Login')}
                        >
                            <Text style={styles.footerText}>Remember password? </Text>
                            <Text style={styles.loginLink}>Login</Text>
                        </TouchableOpacity>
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
        paddingTop: 120, // Consistent with Login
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
        marginBottom: 20,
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
    actionBtn: {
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
        marginTop: 10,
    },
    actionBtnText: {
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

export default ForgotPasswordScreen;
