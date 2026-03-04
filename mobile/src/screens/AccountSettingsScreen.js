// src/screens/AccountSettingsScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, TextInput, ScrollView, Image, ActivityIndicator } from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { COLORS } from '../theme/theme';
import api from '../api/api';

const AccountSettingsScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState({
        display_name: 'Sarah Jenkins',
        email: 'sarah.j@example.com',
        phone: '+1 (555) 123-4567',
        joined: 'March 2023'
    });

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        try {
            setLoading(true);
            const res = await api.get('/auth/me');
            if (res.data.success) {
                setProfile(prev => ({
                    ...prev,
                    display_name: res.data.data.display_name || prev.display_name,
                    email: res.data.data.email || prev.email,
                }));
            }
        } catch (err) {
            console.log('[Account Settings Fetch Error]:', err.message);
        } finally {
            setLoading(false);
        }
    };

    const renderInput = (label, icon, value, showCheck = false) => (
        <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{label}</Text>
            <View style={styles.inputWrapper}>
                <Feather name={icon} size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                    style={styles.input}
                    value={value}
                    editable={true}
                    placeholder={`Enter ${label}`}
                />
                {showCheck && (
                    <MaterialIcons name="check-circle" size={18} color="#10B981" />
                )}
            </View>
        </View>
    );

    const renderSecurityRow = (icon, title, subtitle, hasArrow = true) => (
        <TouchableOpacity style={styles.securityRow}>
            <View style={[styles.securityIconContainer, { backgroundColor: icon === 'lock' ? '#E0F2FE' : '#F0FDF4' }]}>
                <Feather name={icon} size={18} color={icon === 'lock' ? '#0EA5E9' : '#22C55E'} />
            </View>
            <View style={styles.securityTextContainer}>
                <Text style={styles.securityTitle}>{title}</Text>
                {subtitle && <Text style={styles.securitySubtitle}>{subtitle}</Text>}
            </View>
            {hasArrow && <Feather name="chevron-right" size={20} color="#9CA3AF" />}
        </TouchableOpacity>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={COLORS.primaryBlue} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Feather name="chevron-left" size={24} color="#1F2937" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Account Settings</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Profile Picture Section */}
                <View style={styles.profilePicSection}>
                    <View style={styles.avatarWrapper}>
                        <Image
                            source={{ uri: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?ixlib=rb-1.2.1&auto=format&fit=crop&w=256&q=80' }}
                            style={styles.avatar}
                        />
                        <TouchableOpacity style={styles.editIconWrapper}>
                            <Feather name="edit-2" size={12} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.nameText}>{profile.display_name}</Text>
                    <Text style={styles.joinedText}>Joined {profile.joined}</Text>
                </View>

                {/* Form Section */}
                {renderInput('Full Name', 'user', profile.display_name)}
                {renderInput('Email Address', 'mail', profile.email, true)}
                {renderInput('Phone Number', 'phone', profile.phone)}

                {/* Security Section */}
                <Text style={styles.sectionTitle}>Security</Text>
                <View style={styles.securityCard}>
                    {renderSecurityRow('lock', 'Change Password', null)}
                    <View style={styles.separator} />
                    {renderSecurityRow('shield', 'Two-Factor Auth', 'Currently enabled')}
                </View>

                {/* Save Button */}
                <TouchableOpacity style={styles.saveButton}>
                    <Text style={styles.saveButtonText}>Save Changes</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#FFFFFF',
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
    },
    scrollContent: {
        paddingHorizontal: 24,
        paddingBottom: 40,
    },
    profilePicSection: {
        alignItems: 'center',
        marginTop: 20,
        marginBottom: 32,
    },
    avatarWrapper: {
        position: 'relative',
        marginBottom: 16,
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
        borderWidth: 4,
        borderColor: '#F3F4F6',
    },
    editIconWrapper: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#0EA5E9',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#FFFFFF',
    },
    nameText: {
        fontSize: 22,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 4,
    },
    joinedText: {
        fontSize: 14,
        color: '#9CA3AF',
    },
    inputGroup: {
        marginBottom: 20,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#6B7280',
        marginBottom: 8,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F4F6',
        borderRadius: 12,
        paddingHorizontal: 16,
        height: 56,
    },
    inputIcon: {
        marginRight: 12,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: '#111827',
        fontWeight: '500',
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#6B7280',
        marginTop: 12,
        marginBottom: 16,
    },
    securityCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        overflow: 'hidden',
        marginBottom: 32,
    },
    securityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    securityIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    securityTextContainer: {
        flex: 1,
    },
    securityTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: '#111827',
    },
    securitySubtitle: {
        fontSize: 12,
        color: '#9CA3AF',
        marginTop: 2,
    },
    separator: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginHorizontal: 16,
    },
    saveButton: {
        backgroundColor: '#0EA5E9',
        height: 56,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 8,
    },
    saveButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
    },
});

export default AccountSettingsScreen;
