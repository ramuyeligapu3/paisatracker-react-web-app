import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { COLORS, SPACING, BORDER_RADIUS } from '../theme/theme';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import api from '../api/api';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as SecureStore from 'expo-secure-store';

const ExportScreen = () => {
    const [loadingAction, setLoadingAction] = useState(null);

    const getAuthHeaders = async () => {
        const token = await SecureStore.getItemAsync('accessToken');
        return token ? { Authorization: `Bearer ${token}` } : {};
    };

    const downloadFile = async (endpoint, filename, actionName) => {
        try {
            setLoadingAction(actionName);

            const headers = await getAuthHeaders();
            const url = `${api.defaults.baseURL}/api${endpoint}`;
            const fileUri = `${FileSystem.documentDirectory}${filename}`;

            console.log(`[Export] Downloading ${filename} from ${url}`);

            const downloadRes = await FileSystem.downloadAsync(url, fileUri, { headers });

            if (downloadRes.status === 200) {
                const canShare = await Sharing.isAvailableAsync();
                if (canShare) {
                    await Sharing.shareAsync(downloadRes.uri, {
                        mimeType: filename.endsWith('.csv') ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                        dialogTitle: `Export ${filename}`,
                        UTI: filename.endsWith('.csv') ? 'public.comma-separated-values-text' : 'com.microsoft.excel.xls'
                    });
                } else {
                    Alert.alert("Success", `File downloaded to: ${downloadRes.uri}`);
                }
            } else {
                console.error("[Export] Download failed with status:", downloadRes.status);
                Alert.alert("Error", "Failed to generate the report from the server.");
            }
        } catch (error) {
            console.error(`[Export] Error downloading ${filename}:`, error);
            Alert.alert("Error", "An unexpected error occurred while downloading the file.");
        } finally {
            setLoadingAction(null);
        }
    };

    const handleExportCSV = () => {
        const dateStr = new Date().toISOString().split('T')[0];
        downloadFile('/export-transactions', `Paisaatracker_Transactions_${dateStr}.csv`, 'csv');
    };

    const handleExportExcel = () => {
        const dateStr = new Date().toISOString().split('T')[0];
        downloadFile('/export-excel', `Paisaatracker_Report_${dateStr}.xlsx`, 'excel');
    };

    const handleEmailSummary = async () => {
        try {
            setLoadingAction('email');
            const res = await api.post('/api/send-monthly-summary');
            if (res.data.success) {
                Alert.alert("Success", "Your monthly summary has been emailed to you!");
            } else {
                Alert.alert("Notice", res.data.message || "Could not send email summary.");
            }
        } catch (error) {
            console.error("[Export] Email Error:", error.message);
            Alert.alert("Error", "Failed to trigger email summary. Ensure your email is verified.");
        } finally {
            setLoadingAction(null);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent}>

                {/* Hero Header */}
                <View style={styles.heroSection}>
                    <View style={styles.heroIconWrapper}>
                        <MaterialIcons name="analytics" size={40} color="#D4AF37" />
                    </View>
                    <Text style={styles.heroTitle}>Exports</Text>
                    <Text style={styles.heroSubtitle}>Generate, download, and share your data securely.</Text>
                </View>

                {/* Report Options List */}
                <View style={styles.listContainer}>

                    {/* CSV Export Card */}
                    <TouchableOpacity
                        style={styles.card}
                        onPress={handleExportCSV}
                        disabled={loadingAction !== null}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.iconBox, { backgroundColor: 'rgba(74, 144, 226, 0.1)' }]}>
                            <FontAwesome5 name="file-csv" size={24} color="#4A90E2" />
                        </View>
                        <View style={styles.cardContent}>
                            <Text style={styles.cardTitle}>Download CSV Raw Data</Text>
                            <Text style={styles.cardDesc}>Export a spreadsheet of all your transactions for custom analysis.</Text>
                        </View>
                        {loadingAction === 'csv' ? (
                            <ActivityIndicator color={COLORS.primary} />
                        ) : (
                            <MaterialIcons name="chevron-right" size={24} color={COLORS.textMuted} />
                        )}
                    </TouchableOpacity>

                    {/* Excel Export Card */}
                    <TouchableOpacity
                        style={[styles.card, styles.cardPremium]}
                        onPress={handleExportExcel}
                        disabled={loadingAction !== null}
                        activeOpacity={0.8}
                    >
                        <View style={styles.proBadge}>
                            <Text style={styles.proBadgeText}>PRO</Text>
                        </View>
                        <View style={[styles.iconBox, { backgroundColor: 'rgba(33, 115, 70, 0.1)' }]}>
                            <FontAwesome5 name="file-excel" size={24} color="#217346" />
                        </View>
                        <View style={styles.cardContent}>
                            <Text style={styles.cardTitle}>Paisaatracker Excel Report</Text>
                            <Text style={styles.cardDesc}>A fully formatted, styled, and aggregated workbook of your financial history.</Text>
                        </View>
                        {loadingAction === 'excel' ? (
                            <ActivityIndicator color={COLORS.primary} />
                        ) : (
                            <MaterialIcons name="chevron-right" size={24} color={COLORS.textMuted} />
                        )}
                    </TouchableOpacity>

                    {/* Email Summary Card */}
                    <TouchableOpacity
                        style={styles.card}
                        onPress={handleEmailSummary}
                        disabled={loadingAction !== null}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.iconBox, { backgroundColor: 'rgba(232, 141, 103, 0.1)' }]}>
                            <MaterialIcons name="forward-to-inbox" size={24} color="#E88D67" />
                        </View>
                        <View style={styles.cardContent}>
                            <Text style={styles.cardTitle}>Email Monthly Summary</Text>
                            <Text style={styles.cardDesc}>Receive an automated, beautifully crafted summary directly to your inbox.</Text>
                        </View>
                        {loadingAction === 'email' ? (
                            <ActivityIndicator color={COLORS.primary} />
                        ) : (
                            <MaterialIcons name="chevron-right" size={24} color={COLORS.textMuted} />
                        )}
                    </TouchableOpacity>

                </View>

                {/* Footer Info */}
                <View style={styles.infoBox}>
                    <MaterialIcons name="security" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                    <Text style={styles.infoText}>All exports are encrypted in transit and bound to your personal Paisaatracker account ID.</Text>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    scrollContent: {
        paddingBottom: SPACING.xxl * 2,
    },
    // Hero Styles
    heroSection: {
        alignItems: 'center',
        paddingVertical: 32,
        paddingHorizontal: SPACING.lg,
        backgroundColor: '#1A362B', // Premium dark green
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        elevation: 15,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 15 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        marginBottom: SPACING.xl,
    },
    heroIconWrapper: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(212, 175, 55, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.md,
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.3)',
    },
    heroTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: 'white',
        letterSpacing: -0.5,
        marginBottom: 8,
    },
    heroSubtitle: {
        fontSize: 15,
        color: 'rgba(255,255,255,0.7)',
        fontWeight: '500',
        textAlign: 'center',
    },
    // List Styles
    listContainer: {
        paddingHorizontal: SPACING.lg,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: BORDER_RADIUS.lg,
        padding: SPACING.lg,
        marginBottom: SPACING.lg,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.border,
        position: 'relative',
        overflow: 'hidden',
    },
    cardPremium: {
        borderColor: '#D4AF37',
        borderWidth: 1.5,
    },
    proBadge: {
        position: 'absolute',
        top: 0,
        right: 0,
        backgroundColor: '#D4AF37',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderBottomLeftRadius: BORDER_RADIUS.md,
    },
    proBadgeText: {
        color: 'white',
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 1,
    },
    iconBox: {
        width: 50,
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.md,
    },
    cardContent: {
        flex: 1,
        marginRight: SPACING.sm,
    },
    cardTitle: {
        fontSize: 17,
        fontWeight: 'bold',
        color: COLORS.text,
        marginBottom: 4,
    },
    cardDesc: {
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 18,
    },
    // Info Box
    infoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: SPACING.lg,
        marginTop: SPACING.lg,
        padding: SPACING.md,
        backgroundColor: 'rgba(78, 122, 94, 0.05)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(78, 122, 94, 0.1)',
    },
    infoText: {
        flex: 1,
        color: COLORS.primary,
        fontSize: 12,
        lineHeight: 18,
    },
});

export default ExportScreen;
