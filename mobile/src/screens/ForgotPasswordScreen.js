// src/screens/ForgotPasswordScreen.js
import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    SafeAreaView,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ScrollView,
} from 'react-native';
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
                <Ionicons name="arrow-back-outline" size={24} color={COLORS.primary} />
            </TouchableOpacity>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
                style={styles.keyboardView}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Premium Hero Section */}
                    <View style={styles.heroSection}>
                        <View style={styles.logoContainer}>
                            <MaterialIcons name="lock-reset" size={48} color="#D4AF37" />
                        </View>
                        <Text style={styles.heroTitle}>Recover Access</Text>
                        <Text style={styles.heroSubtitle}>
                            Enter your email to receive reset instructions
                        </Text>
                    </View>

                    <View style={styles.formContainer}>
                        <View style={styles.formCard}>
                            <Input
                                placeholder="Email Address"
                                value={email}
                                onChangeText={(v) => {
                                    setEmail(v);
                                    if (error) setError(null);
                                }}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                error={error}
                            />

                            <Button
                                title="Send Reset Link"
                                onPress={handleResetPassword}
                                loading={loading}
                                style={styles.actionBtn}
                            />

                            <TouchableOpacity
                                style={styles.linkButton}
                                onPress={() => navigation.navigate('Login')}
                            >
                                <Text style={styles.linkText}>Return to Login</Text>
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
        backgroundColor: COLORS.background,
    },
    keyboardView: {
        flex: 1,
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
        fontSize: 34,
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
    actionBtn: {
        marginTop: SPACING.md,
    },
    linkButton: {
        alignItems: 'center',
        marginTop: SPACING.xl,
        paddingBottom: SPACING.xl,
    },
    linkText: {
        color: COLORS.primary,
        fontSize: 15,
        fontWeight: 'bold',
    },
});

export default ForgotPasswordScreen;
