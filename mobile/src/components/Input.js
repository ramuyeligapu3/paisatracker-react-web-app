import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { Ionicons } from '@expo/vector-icons';

const Input = ({ label, error, secureTextEntry, ...props }) => {
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isFocused, setIsFocused] = useState(false);

    const togglePasswordVisibility = () => {
        setIsPasswordVisible(!isPasswordVisible);
    };

    return (
        <View style={styles.container}>
            {label ? <Text style={[styles.label, isFocused && { color: COLORS.primary }]}>{String(label)}</Text> : null}
            <View style={[
                styles.inputWrapper,
                isFocused && styles.inputWrapperFocused,
                error ? styles.inputWrapperError : null
            ]}>
                <TextInput
                    style={styles.input}
                    placeholderTextColor={COLORS.textMuted}
                    secureTextEntry={secureTextEntry && !isPasswordVisible}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    {...props}
                />
                {secureTextEntry && (
                    <TouchableOpacity
                        onPress={togglePasswordVisibility}
                        style={styles.eyeIcon}
                        activeOpacity={0.7}
                    >
                        <Ionicons
                            name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
                            size={22}
                            color={isFocused ? COLORS.primary : COLORS.textMuted}
                        />
                    </TouchableOpacity>
                )}
            </View>
            {error ? <Text style={styles.errorText}>{String(error)}</Text> : null}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: SPACING.lg,
        width: '100%',
    },
    label: {
        fontSize: 13,
        fontWeight: '700',
        color: COLORS.textMuted,
        marginBottom: 8,
        marginLeft: 4,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg || 12,
        borderWidth: 1.5,
        borderColor: COLORS.border,
        paddingHorizontal: SPACING.md,
        height: 56,
        // Premium Shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        elevation: 2,
    },
    inputWrapperFocused: {
        borderColor: COLORS.primary,
        backgroundColor: '#F7F9F7', // Subtle green-tinted background when focused
        shadowOpacity: 0.1,
        shadowRadius: 10,
    },
    inputWrapperError: {
        borderColor: COLORS.danger,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: COLORS.text,
        height: '100%',
        fontWeight: '500',
    },
    eyeIcon: {
        padding: 4,
    },
    errorText: {
        color: COLORS.danger,
        fontSize: 12,
        marginTop: 6,
        marginLeft: SPACING.sm,
        fontWeight: '500',
    },
});

export default Input;
