import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import CreativeLoader from './CreativeLoader';

const Button = ({ title, onPress, loading, variant = 'primary', style }) => {
    const isSecondary = variant === 'secondary';
    const isOutline = variant === 'outline';

    const getButtonStyle = () => {
        if (isOutline) return styles.outlineButton;
        if (isSecondary) return styles.secondaryButton;
        return styles.primaryButton;
    };

    const getTextStyle = () => {
        if (isOutline) return styles.outlineText;
        if (isSecondary) return styles.secondaryText;
        return styles.primaryText;
    };

    // Strict boolean for disabled prop
    const isDisabled = loading === true;

    return (
        <TouchableOpacity
            style={[styles.baseButton, getButtonStyle(), style]}
            onPress={onPress}
            disabled={isDisabled}
            activeOpacity={0.8}
        >
            {loading === true ? (
                <CreativeLoader size={26} color={isOutline ? COLORS.primary : 'white'} />
            ) : (
                <Text style={[styles.baseText, getTextStyle()]}>{String(title)}</Text>
            )}
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    baseButton: {
        paddingVertical: SPACING.md,
        paddingHorizontal: SPACING.xl,
        borderRadius: BORDER_RADIUS.pill,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
    },
    baseText: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    primaryButton: {
        backgroundColor: COLORS.primary,
        elevation: 4,
    },
    primaryText: {
        color: 'white',
    },
    secondaryButton: {
        backgroundColor: COLORS.secondary,
        elevation: 2,
    },
    secondaryText: {
        color: COLORS.text,
    },
    outlineButton: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: COLORS.primary,
    },
    outlineText: {
        color: COLORS.primary,
    },
});

export default Button;
