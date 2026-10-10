// src/screens/PaymentScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Linking,
  Platform,
  ActivityIndicator,
  StatusBar,
  Modal,
  DeviceEventEmitter
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Polygon, Text as SvgText, G } from 'react-native-svg';
import * as WebBrowser from 'expo-web-browser';
import { WebView } from 'react-native-webview';
import api from '../api/api';

import { COLORS, DARK_COLORS } from '../theme/theme';
import * as SecureStore from 'expo-secure-store';

// Official NPCI UPI Logo Component
const UpiLogoSvg = ({ width = 72, height = 26, isDark = false }) => (
  <Svg width={width} height={height} viewBox="0 0 90 32" fill="none">
    <SvgText
      x="0"
      y="24"
      fill={isDark ? '#FFFFFF' : '#0F172A'}
      fontSize="26"
      fontWeight="900"
      fontStyle="italic"
      letterSpacing="-1"
    >
      UPI
    </SvgText>
    <G transform="translate(52, 6)">
      <Polygon points="0,2 12,11 0,20" fill="#FF671F" />
      <Polygon points="6,2 18,11 6,20" fill="#046A38" />
    </G>
  </Svg>
);

// Official PayU Logo Component
const PayULogoSvg = ({ width = 54, height = 36 }) => (
  <Svg width={width} height={height} viewBox="0 0 54 36" fill="none">
    <G>
      <Polygon points="0,0 54,0 54,36 0,36" fill="#002B49" rx="8" />
      <SvgText x="7" y="24" fill="#FFFFFF" fontSize="15" fontWeight="900" fontFamily="sans-serif" letterSpacing="-0.5">
        Pay
      </SvgText>
      <SvgText x="36" y="24" fill="#8CB82B" fontSize="16" fontWeight="900" fontFamily="sans-serif">
        U
      </SvgText>
    </G>
  </Svg>
);

// Official Razorpay Logo Component
const RazorpayLogoSvg = ({ width = 72, height = 36 }) => (
  <Svg width={width} height={height} viewBox="0 0 80 36" fill="none">
    <G>
      <Polygon points="0,0 80,0 80,36 0,36" fill="#02042B" rx="8" />
      <G transform="translate(5, 9)">
        <Polygon points="2,16 10,2 16,2 8,16" fill="#0B72E7" />
        <Polygon points="7,16 15,2 20,2 12,16" fill="#52B6FF" />
        <SvgText x="22" y="13" fill="#FFFFFF" fontSize="10" fontWeight="900" fontFamily="sans-serif" letterSpacing="-0.2">
          Razorpay
        </SvgText>
      </G>
    </G>
  </Svg>
);

// Authentic SVG Brand Icons for each UPI App
const PhonePeLogoSvg = ({ size = 36 }) => (
  <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
    <G>
      <Polygon points="0,0 40,0 40,40 0,40" fill="#5F259F" rx="10" />
      <SvgText
        x="20"
        y="28"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="22"
        fontWeight="900"
        fontFamily="sans-serif"
      >
        पे
      </SvgText>
    </G>
  </Svg>
);

const GPayLogoSvg = ({ size = 36 }) => (
  <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
    <G>
      <Polygon points="0,0 40,0 40,40 0,40" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" rx="10" />
      <SvgText x="7" y="25" fill="#4285F4" fontSize="15" fontWeight="900">G</SvgText>
      <SvgText x="18" y="25" fill="#5F6368" fontSize="13" fontWeight="800">Pay</SvgText>
      <G transform="translate(5, 28)">
        <Polygon points="0,0 8,0 8,2 0,2" fill="#34A853" />
        <Polygon points="8,0 17,0 17,2 8,2" fill="#EA4335" />
        <Polygon points="17,0 26,0 26,2 17,2" fill="#FBBC05" />
      </G>
    </G>
  </Svg>
);

const PaytmLogoSvg = ({ size = 36 }) => (
  <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
    <G>
      <Polygon points="0,0 40,0 40,40 0,40" fill="#002E6E" rx="10" />
      <SvgText x="20" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="900">Pay</SvgText>
      <SvgText x="20" y="31" textAnchor="middle" fill="#00BAF2" fontSize="11" fontWeight="900">tm</SvgText>
    </G>
  </Svg>
);

const AmazonPayLogoSvg = ({ size = 36 }) => (
  <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
    <G>
      <Polygon points="0,0 40,0 40,40 0,40" fill="#232F3E" rx="10" />
      <SvgText x="20" y="17" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="900">amazon</SvgText>
      <SvgText x="20" y="27" textAnchor="middle" fill="#FF9900" fontSize="8" fontWeight="800">pay</SvgText>
      <Polygon points="12,30 28,30 20,34" fill="#FF9900" />
    </G>
  </Svg>
);

const BhimLogoSvg = ({ size = 36 }) => (
  <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
    <G>
      <Polygon points="0,0 40,0 40,40 0,40" fill="#00458C" rx="10" />
      <Polygon points="5,5 20,5 12,35 0,35" fill="#FF671F" opacity="0.9" />
      <SvgText x="22" y="26" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="900" fontStyle="italic">BHIM</SvgText>
    </G>
  </Svg>
);

const renderUpiBrandIcon = (id) => {
  if (id === 'gpay') return <GPayLogoSvg size={38} />;
  if (id === 'phonepe') return <PhonePeLogoSvg size={38} />;
  if (id === 'paytm') return <PaytmLogoSvg size={38} />;
  if (id === 'amazonpay') return <AmazonPayLogoSvg size={38} />;
  if (id === 'bhim') return <BhimLogoSvg size={38} />;
  return null;
};

const MASTER_UPI_APPS = [
  { id: 'phonepe', name: 'PhonePe', sub: 'Instant PhonePe App Pay', brandColor: '#5F259F', pkg: 'com.phonepe.app', scheme: 'phonepe' },
  { id: 'gpay', name: 'Google Pay', sub: 'Instant GPay Intent Pay', brandColor: '#4285F4', pkg: 'com.google.android.apps.nbu.paisa.user', scheme: 'gpay' },
  { id: 'paytm', name: 'Paytm UPI', sub: 'Instant Paytm Wallet & UPI', brandColor: '#00BAF2', pkg: 'net.one97.paytm', scheme: 'paytm' },
  { id: 'amazonpay', name: 'Amazon Pay', sub: 'Instant Amazon Pay UPI', brandColor: '#FF9900', pkg: 'in.amazon.mShop.android.shopping', scheme: 'amazonpay' },
  { id: 'bhim', name: 'BHIM UPI', sub: 'Direct Bank Transfer via BHIM', brandColor: '#00458C', pkg: 'in.org.npci.upiapp', scheme: 'bhim' }
];

const PaymentScreen = ({ route, navigation }) => {
  const { selectedPlan } = route.params || {};

  const [darkMode, setDarkMode] = useState(false);
  const [installedUpiApps, setInstalledUpiApps] = useState(MASTER_UPI_APPS);
  const [mainPaymentMethod, setMainPaymentMethod] = useState('upi'); // 'upi' | 'payu_web'
  const [selectedUpiApp, setSelectedUpiApp] = useState('phonepe');
  const [isProcessing, setIsProcessing] = useState(false);
  const [upiId, setUpiId] = useState('priyasharma@okaxis');

  const [paymentStatusModal, setPaymentStatusModal] = useState({
    visible: false,
    type: 'verifying',
    title: '',
    message: '',
    paymentId: ''
  });

  const [embeddedWebView, setEmbeddedWebView] = useState({
    visible: false,
    url: '',
    paymentId: ''
  });


  const activeColors = darkMode ? DARK_COLORS : COLORS;

  useEffect(() => {
    SecureStore.getItemAsync('dark_mode_enabled').then(val => {
      if (val === 'true') setDarkMode(true);
    });
    detectInstalledUpiApps();
  }, []);

  const detectInstalledUpiApps = async () => {
    const detected = [];
    for (const app of MASTER_UPI_APPS) {
      try {
        let testUrl = Platform.OS === 'android'
          ? `intent://pay#Intent;scheme=upi;package=${app.pkg};end`
          : `${app.scheme}://upi/pay`;

        const canOpen = await Linking.canOpenURL(testUrl);
        if (canOpen) {
          detected.push(app);
        }
      } catch (e) {
        // Fallback silently
      }
    }

    const finalApps = detected.length > 0 ? detected : MASTER_UPI_APPS;
    setInstalledUpiApps(finalApps);
    if (finalApps.length > 0) {
      setSelectedUpiApp(finalApps[0].id);
    }
  };

  const planPrice = Number(selectedPlan?.price) || 499;
  const gstAmount = Math.round(planPrice * 0.18);
  const grandTotal = planPrice + gstAmount;

  const handlePaymentInitiated = async (paymentId) => {
    setPaymentStatusModal({
      visible: true,
      type: 'verifying',
      title: 'Verifying Payment... ⏳',
      message: 'Connecting to bank & gateway. Please wait a moment while we confirm your payment status.',
      paymentId: paymentId
    });

    let attempts = 0;
    const maxAttempts = 6;
    const pollInterval = 1500;

    const pollStatus = async () => {
      attempts += 1;
      try {
        const res = await api.get(`/api/payments/${paymentId}/status`);
        const statusStr = (res.data?.status || 'pending').toLowerCase();

        if (statusStr === 'success' || statusStr === 'captured') {
          DeviceEventEmitter.emit('refresh_profile');

          setPaymentStatusModal({
            visible: true,
            type: 'success',
            title: 'Payment Successful! 🎉',
            message: 'Your subscription plan has been activated successfully. All Pro features are now unlocked!',
            paymentId: paymentId
          });
          return;
        } else if (statusStr === 'failed' || statusStr === 'failure' || statusStr === 'cancelled') {
          setPaymentStatusModal({
            visible: true,
            type: 'failure',
            title: 'Payment Failed / Cancelled ❌',
            message: 'The transaction could not be completed. No charges were deducted.',
            paymentId: paymentId
          });
          return;
        }
      } catch (err) {
        console.log('[Status Poll Error]:', err.message);
      }

      if (attempts < maxAttempts) {
        setTimeout(pollStatus, pollInterval);
      } else {
        setPaymentStatusModal({
          visible: true,
          type: 'pending',
          title: 'Payment Initiated ⏳',
          message: 'Your payment request was sent. Please complete the prompt in your UPI app.',
          paymentId: paymentId
        });
      }
    };

    setTimeout(pollStatus, 1000);
  };

  const handlePayNow = async () => {
    if (!selectedPlan || isProcessing) return;
    setIsProcessing(true);

    try {
      const targetGateway = mainPaymentMethod === 'razorpay' ? 'razorpay' : 'payu';
      const idempotencyKey = `idem_mob_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      
      const res = await api.post('/api/payments/buy-plan', {
        plan_id: selectedPlan.plan_id || 'pro',
        gateway: targetGateway,
        upi_app: selectedUpiApp
      }, {
        headers: {
          'Idempotency-Key': idempotencyKey
        }
      });

      if (!res.data || !res.data.success) {
        Alert.alert('Checkout Error', res.data?.detail || 'Could not initiate checkout.');
        setIsProcessing(false);
        return;
      }

      const paymentId = res.data.payment_id;
      const checkoutUrl = res.data.redirect_url;
      const rawDeeplink = res.data.deeplink || res.data.raw_reference?.intentURIData;

      // Handle Razorpay Checkout via Embedded In-App WebView Modal
      if (targetGateway === 'razorpay') {
        if (checkoutUrl) {
          setEmbeddedWebView({
            visible: true,
            url: checkoutUrl,
            paymentId: paymentId
          });
        } else {
          Alert.alert('Checkout Error', 'Unable to initialize Razorpay checkout.');
        }
        return;
      }

      if (selectedUpiApp !== 'payu_web' && rawDeeplink) {
        let cleanParams = rawDeeplink
          .replace(/^(upi|intent):\/\/pay\??/, '')
          .replace(/#Intent;.*$/i, '');

        const selectedAppObj = MASTER_UPI_APPS.find(a => a.id === selectedUpiApp);

        let primaryUrl = `upi://pay?${cleanParams}`;
        if (Platform.OS === 'android' && selectedAppObj?.pkg) {
          primaryUrl = `intent://pay?${cleanParams}#Intent;scheme=upi;package=${selectedAppObj.pkg};end`;
        }

        let opened = false;
        try {
          await Linking.openURL(primaryUrl);
          opened = true;
          setTimeout(() => handlePaymentInitiated(paymentId), 2000);
          return;
        } catch (err1) {
          console.log('[Direct Intent Failed, trying custom scheme]:', err1.message);

          if (selectedAppObj?.scheme) {
            try {
              const customSchemeUrl = `${selectedAppObj.scheme}://pay?${cleanParams}`;
              await Linking.openURL(customSchemeUrl);
              opened = true;
              setTimeout(() => handlePaymentInitiated(paymentId), 2000);
              return;
            } catch (errScheme) {
              console.log('[Custom Scheme Failed]:', errScheme.message);
            }
          }

          try {
            const genericUpi = `upi://pay?${cleanParams}`;
            await Linking.openURL(genericUpi);
            opened = true;
            setTimeout(() => handlePaymentInitiated(paymentId), 2000);
            return;
          } catch (err2) {
            console.log('[UPI Intent Launch Warning]:', err2.message);
          }
        }

        if (!opened) {
          Alert.alert(
            `${selectedAppObj?.name || 'UPI App'} Not Available`,
            `Could not open ${selectedAppObj?.name || 'the selected UPI app'}. Please verify the app is installed, or select PayU Hosted Checkout.`,
            [{ text: 'OK' }]
          );
          setIsProcessing(false);
          return;
        }
      }

      if (checkoutUrl) {
        setEmbeddedWebView({
          visible: true,
          url: checkoutUrl,
          paymentId: paymentId
        });
      } else {
        Alert.alert('Success', 'Order initiated successfully.');
      }

    } catch (err) {
      console.log('[Subscribe Error]:', err.response?.data || err.message);
      Alert.alert('Payment Failed', err.response?.data?.detail || 'Unable to complete payment request.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: activeColors.background }]}>
      <StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} />

      {/* Top Header */}
      <View style={[styles.topHeader, { backgroundColor: activeColors.background }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.backBtn, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}
        >
          <Feather name="arrow-left" size={20} color={activeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: activeColors.text }]}>Payment Option</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Plan Summary Banner */}
        <View style={[styles.summaryCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
          <View style={styles.planBadgeRow}>
            <View style={[styles.proBadge, { backgroundColor: activeColors.primary }]}>
              <MaterialCommunityIcons name="lightning-bolt" size={14} color="#FFFFFF" />
              <Text style={styles.proBadgeText}>{selectedPlan?.name?.toUpperCase() || 'PRO PLAN'}</Text>
            </View>
            <Text style={[styles.planCycleText, { color: activeColors.textMuted }]}>
              Billed {selectedPlan?.billing_cycle || 'yearly'}
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: activeColors.border }]} />

          <View style={styles.summaryRow}>
            <Text style={[styles.summaryText, { color: activeColors.textMuted }]}>Subtotal</Text>
            <Text style={[styles.summaryValue, { color: activeColors.text }]}>₹{planPrice.toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryText, { color: activeColors.textMuted }]}>GST (18%)</Text>
            <Text style={[styles.summaryValue, { color: activeColors.text }]}>₹{gstAmount.toLocaleString()}</Text>
          </View>

          <View style={[styles.divider, { backgroundColor: activeColors.border }]} />

          <View style={styles.summaryRow}>
            <Text style={[styles.totalLabel, { color: activeColors.text }]}>Total Amount</Text>
            <Text style={[styles.totalValueBrand, { color: activeColors.primary }]}>₹{grandTotal.toLocaleString()}</Text>
          </View>
        </View>

        {/* Select Payment Method Heading */}
        <View style={{ marginTop: 22, marginBottom: 12 }}>
          <Text style={[styles.sectionHeading, { color: activeColors.text }]}>Select Payment Option</Text>
        </View>

        {/* Payment Method Cards */}
        <View style={{ gap: 10, marginBottom: 14 }}>
          {/* Card 1: UPI Instant Payment */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.upiBrandCard,
              {
                backgroundColor: mainPaymentMethod === 'upi'
                  ? (darkMode ? 'rgba(42, 187, 140, 0.15)' : 'rgba(42, 187, 140, 0.08)')
                  : activeColors.card,
                borderColor: mainPaymentMethod === 'upi' ? activeColors.primary : activeColors.border
              }
            ]}
            onPress={() => {
              setMainPaymentMethod('upi');
              if (installedUpiApps.length > 0 && installedUpiApps[0].id !== 'payu_web') {
                setSelectedUpiApp(installedUpiApps[0].id);
              } else {
                setSelectedUpiApp('phonepe');
              }
            }}
          >
            <View style={[styles.brandIconBox, { backgroundColor: darkMode ? '#2C3530' : '#FFFFFF', width: 50, borderWidth: 1, borderColor: activeColors.border }]}>
              <UpiLogoSvg width={44} height={16} isDark={darkMode} />
            </View>

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.upiBrandName, { color: activeColors.text }]}>UPI Instant Payment</Text>
              <Text style={[styles.upiBrandSub, { color: activeColors.textMuted }]}>Instant S2S Intent via Native Apps</Text>
            </View>

            <View style={[styles.radioButton, { borderColor: mainPaymentMethod === 'upi' ? activeColors.primary : activeColors.textMuted }]}>
              {mainPaymentMethod === 'upi' && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
            </View>
          </TouchableOpacity>

          {/* Card 2: PayU Hosted */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.upiBrandCard,
              {
                backgroundColor: mainPaymentMethod === 'payu_web'
                  ? (darkMode ? 'rgba(42, 187, 140, 0.15)' : 'rgba(42, 187, 140, 0.08)')
                  : activeColors.card,
                borderColor: mainPaymentMethod === 'payu_web' ? activeColors.primary : activeColors.border
              }
            ]}
            onPress={() => {
              setMainPaymentMethod('payu_web');
              setSelectedUpiApp('payu_web');
            }}
          >
            <PayULogoSvg width={54} height={36} />

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.upiBrandName, { color: activeColors.text }]}>PayU Hosted</Text>
              <Text style={[styles.upiBrandSub, { color: activeColors.textMuted }]}>Cards, NetBanking, Wallets & UPI</Text>
            </View>

            <View style={[styles.radioButton, { borderColor: mainPaymentMethod === 'payu_web' ? activeColors.primary : activeColors.textMuted }]}>
              {mainPaymentMethod === 'payu_web' && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
            </View>
          </TouchableOpacity>

          {/* Card 3: Razorpay Express */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.upiBrandCard,
              {
                backgroundColor: mainPaymentMethod === 'razorpay'
                  ? (darkMode ? 'rgba(42, 187, 140, 0.15)' : 'rgba(42, 187, 140, 0.08)')
                  : activeColors.card,
                borderColor: mainPaymentMethod === 'razorpay' ? activeColors.primary : activeColors.border
              }
            ]}
            onPress={() => {
              setMainPaymentMethod('razorpay');
              setSelectedUpiApp('razorpay');
            }}
          >
            <RazorpayLogoSvg width={72} height={36} />

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.upiBrandName, { color: activeColors.text }]}>Razorpay Express</Text>
              <Text style={[styles.upiBrandSub, { color: activeColors.textMuted }]}>Instant UPI, Cards & NetBanking</Text>
            </View>

            <View style={[styles.radioButton, { borderColor: mainPaymentMethod === 'razorpay' ? activeColors.primary : activeColors.textMuted }]}>
              {mainPaymentMethod === 'razorpay' && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
            </View>
          </TouchableOpacity>
        </View>


        {/* Installed UPI Apps List */}
        {mainPaymentMethod === 'upi' && (
          <View style={[styles.inputBoxCard, { backgroundColor: activeColors.card, borderColor: activeColors.border, marginBottom: 16 }]}>
            <Text style={[styles.inputLabel, { color: activeColors.textMuted, marginBottom: 10 }]}>
              Select UPI App to Pay
            </Text>

            <View style={styles.upiAppListContainer}>
              {installedUpiApps.filter(a => a.id !== 'payu_web').map(app => {
                const isSelected = selectedUpiApp === app.id;
                return (
                  <TouchableOpacity
                    key={app.id}
                    activeOpacity={0.8}
                    style={[
                      styles.upiBrandCard,
                      {
                        backgroundColor: isSelected
                          ? (darkMode ? 'rgba(42, 187, 140, 0.15)' : 'rgba(42, 187, 140, 0.08)')
                          : (darkMode ? '#1E2421' : '#F8FAFC'),
                        borderColor: isSelected ? activeColors.primary : activeColors.border
                      }
                    ]}
                    onPress={() => setSelectedUpiApp(app.id)}
                  >
                    {renderUpiBrandIcon(app.id)}

                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[styles.upiBrandName, { color: activeColors.text }]}>{app.name}</Text>
                      <Text style={[styles.upiBrandSub, { color: activeColors.textMuted }]}>{app.sub}</Text>
                    </View>

                    <View style={[styles.radioButton, { borderColor: isSelected ? activeColors.primary : activeColors.textMuted }]}>
                      {isSelected && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Primary Pay Now Button */}
        <TouchableOpacity
          disabled={isProcessing}
          style={[styles.primaryCtaBtn, { backgroundColor: activeColors.primary, shadowColor: activeColors.primary }]}
          onPress={handlePayNow}
        >
          {isProcessing ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.primaryCtaText}>
              Pay Now — ₹{grandTotal.toLocaleString()}
            </Text>
          )}
        </TouchableOpacity>

        {/* SSL Security */}
        <View style={styles.sslSecurityRow}>
          <Feather name="lock" size={13} color={activeColors.textMuted} />
          <Text style={[styles.sslSecurityText, { color: activeColors.textMuted }]}>
            Secured with 256-bit SSL encryption
          </Text>
        </View>
      </ScrollView>

      {/* Payment Result Status Popup Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={paymentStatusModal.visible}
        onRequestClose={() => {
          setPaymentStatusModal(prev => ({ ...prev, visible: false }));
          DeviceEventEmitter.emit('refresh_profile');
          navigation.navigate('Profile');
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View
              style={[
                styles.modalIconBox,
                {
                  backgroundColor: paymentStatusModal.type === 'success'
                    ? 'rgba(16, 185, 129, 0.15)'
                    : paymentStatusModal.type === 'verifying'
                      ? 'rgba(59, 130, 246, 0.15)'
                      : paymentStatusModal.type === 'pending'
                        ? 'rgba(245, 158, 11, 0.15)'
                        : 'rgba(239, 68, 68, 0.15)'
                }
              ]}
            >
              {paymentStatusModal.type === 'verifying' ? (
                <ActivityIndicator size="large" color="#3B82F6" />
              ) : (
                <Ionicons
                  name={
                    paymentStatusModal.type === 'success'
                      ? 'checkmark-circle'
                      : paymentStatusModal.type === 'pending'
                        ? 'time'
                        : 'close-circle'
                  }
                  size={48}
                  color={
                    paymentStatusModal.type === 'success'
                      ? '#10B981'
                      : paymentStatusModal.type === 'pending'
                        ? '#F59E0B'
                        : '#EF4444'
                  }
                />
              )}
            </View>

            <Text style={[styles.modalTitle, { color: activeColors.text }]}>
              {paymentStatusModal.title}
            </Text>
            <Text style={[styles.modalMessage, { color: activeColors.textMuted }]}>
              {paymentStatusModal.message}
            </Text>

            {paymentStatusModal.paymentId ? (
              <View style={[styles.modalTxnBox, { backgroundColor: darkMode ? '#1E2421' : '#F8FAFC' }]}>
                <Text style={[styles.modalTxnLabel, { color: activeColors.textMuted }]}>Ref ID:</Text>
                <Text style={[styles.modalTxnValue, { color: activeColors.text }]}>{paymentStatusModal.paymentId}</Text>
              </View>
            ) : null}

            {paymentStatusModal.type !== 'verifying' && (
              <TouchableOpacity
                style={[
                  styles.modalCtaBtn,
                  {
                    backgroundColor: paymentStatusModal.type === 'success'
                      ? activeColors.primary
                      : paymentStatusModal.type === 'pending'
                        ? '#F59E0B'
                        : '#EF4444'
                  }
                ]}
                onPress={() => {
                  setPaymentStatusModal(prev => ({ ...prev, visible: false }));
                  DeviceEventEmitter.emit('refresh_profile');
                  navigation.navigate('Profile');
                }}
              >
                <Text style={styles.modalCtaText}>
                  {paymentStatusModal.type === 'success' ? 'Great, View Purchase History' : 'Close & View History'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* 100% Embedded In-Screen Native WebView Modal for Razorpay / PayU Gateway Checkout */}
      <Modal
        visible={embeddedWebView.visible}
        animationType="slide"
        hardwareAccelerated={true}
        onRequestClose={() => {
          Alert.alert(
            'Cancel Payment?',
            'Are you sure you want to exit the checkout? Any in-progress transaction will be cancelled.',
            [
              { text: 'Resume Payment', style: 'cancel' },
              {
                text: 'Exit & Cancel',
                style: 'destructive',
                onPress: () => {
                  const pid = embeddedWebView.paymentId;
                  setEmbeddedWebView({ visible: false, url: '', paymentId: '' });
                  if (pid) handlePaymentInitiated(pid);
                }
              }
            ]
          );
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: activeColors.background }}>
          {/* Production Top Bar */}
          <View style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: activeColors.border,
            backgroundColor: activeColors.card
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                backgroundColor: mainPaymentMethod === 'razorpay' ? 'rgba(11, 114, 231, 0.12)' : 'rgba(42, 187, 140, 0.12)',
                borderWidth: 1,
                borderColor: mainPaymentMethod === 'razorpay' ? 'rgba(11, 114, 231, 0.3)' : 'rgba(42, 187, 140, 0.3)',
                justifyContent: 'center',
                alignItems: 'center'
              }}>
                <MaterialCommunityIcons
                  name="shield-check"
                  size={20}
                  color={mainPaymentMethod === 'razorpay' ? '#0B72E7' : activeColors.primary}
                />
              </View>
              <View>
                <Text style={{ fontSize: 15, fontWeight: '800', color: activeColors.text }}>
                  {mainPaymentMethod === 'razorpay' ? 'Razorpay Express' : 'PayU Gateway'}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                  <Feather name="lock" size={10} color={activeColors.primary} />
                  <Text style={{ fontSize: 11, fontWeight: '600', color: activeColors.textMuted }}>
                    PaisaTracker Verified • 256-Bit SSL
                  </Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {/* Amount Tag */}
              <View style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: darkMode ? 'rgba(16, 185, 129, 0.15)' : 'rgba(16, 185, 129, 0.1)',
                borderWidth: 1,
                borderColor: 'rgba(16, 185, 129, 0.3)'
              }}>
                <Text style={{ fontSize: 13, fontWeight: '900', color: activeColors.primary }}>
                  ₹{grandTotal.toLocaleString()}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => {
                  Alert.alert(
                    'Cancel Payment?',
                    'Are you sure you want to exit the payment checkout?',
                    [
                      { text: 'Resume Payment', style: 'cancel' },
                      {
                        text: 'Exit',
                        style: 'destructive',
                        onPress: () => {
                          const pid = embeddedWebView.paymentId;
                          setEmbeddedWebView({ visible: false, url: '', paymentId: '' });
                          if (pid) handlePaymentInitiated(pid);
                        }
                      }
                    ]
                  );
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: darkMode ? '#2C3530' : '#F1F5F9',
                  justifyContent: 'center',
                  alignItems: 'center'
                }}
              >
                <Ionicons name="close" size={20} color={activeColors.text} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Sub-Header Security Reassurance Strip */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 6,
            backgroundColor: darkMode ? '#151D19' : '#ECFDF5',
            borderBottomWidth: 1,
            borderBottomColor: darkMode ? '#1E2C25' : '#D1FAE5'
          }}>
            <Ionicons name="shield-checkmark" size={13} color="#10B981" />
            <Text style={{ fontSize: 11, fontWeight: '700', color: darkMode ? '#6EE7B7' : '#047857' }}>
              Encrypted Session • Do not close or press back during transaction
            </Text>
          </View>

          {embeddedWebView.url ? (
            <WebView
              source={{
                uri: embeddedWebView.url,
                headers: {
                  'Bypass-Tunnel-Reminder': 'true',
                  'bypass-tunnel-reminder': 'true',
                  'ngrok-skip-browser-warning': 'true'
                }
              }}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              thirdPartyCookiesEnabled={true}
              sharedCookiesEnabled={true}
              allowFileAccess={true}
              saveFormData={true}
              originWhitelist={['*']}
              startInLoadingState={true}
              renderLoading={() => (
                <View style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: 0,
                  justifyContent: 'center',
                  alignItems: 'center',
                  backgroundColor: activeColors.background,
                  paddingHorizontal: 24
                }}>
                  <View style={{
                    width: 68,
                    height: 68,
                    borderRadius: 34,
                    backgroundColor: darkMode ? 'rgba(16, 185, 129, 0.15)' : 'rgba(16, 185, 129, 0.1)',
                    justifyContent: 'center',
                    alignItems: 'center',
                    marginBottom: 16
                  }}>
                    <ActivityIndicator size="large" color={activeColors.primary} />
                  </View>

                  <Text style={{ color: activeColors.text, fontSize: 17, fontWeight: '900', textAlign: 'center' }}>
                    Connecting to Payment Gateway...
                  </Text>
                  <Text style={{ marginTop: 6, color: activeColors.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18 }}>
                    Establishing bank-grade end-to-end encrypted connection. Please wait a moment.
                  </Text>
                </View>
              )}
              onShouldStartLoadWithRequest={(request) => {
                const { url } = request;
                console.log('[Embedded WebView Request]:', url);

                if (url.startsWith('http://') || url.startsWith('https://')) {
                  return true;
                }

                if (
                  url.startsWith('upi://') ||
                  url.startsWith('intent://') ||
                  url.startsWith('phonepe://') ||
                  url.startsWith('gpay://') ||
                  url.startsWith('paytm://') ||
                  url.startsWith('bhim://')
                ) {
                  Linking.openURL(url).catch((err) => {
                    console.log('[UPI Launch Warning]:', err.message);
                    Alert.alert(
                      'UPI App Not Found',
                      'Could not open the selected UPI app. Please try paying via Card or Netbanking.'
                    );
                  });
                  return false;
                }

                return true;
              }}
              onNavigationStateChange={(navState) => {
                const navUrl = navState.url;
                console.log('[Embedded WebView Nav]:', navUrl);

                if (
                  navUrl.includes('/verify') ||
                  navUrl.includes('/payu/callback') ||
                  navUrl.includes('/plans') ||
                  navUrl.includes('status=') ||
                  navUrl.includes('payment=')
                ) {
                  const pid = embeddedWebView.paymentId;
                  setEmbeddedWebView({ visible: false, url: '', paymentId: '' });
                  if (pid) handlePaymentInitiated(pid);
                }
              }}
              onError={(syntheticEvent) => {
                const { nativeEvent } = syntheticEvent;
                console.warn('[WebView Error]:', nativeEvent);
              }}
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};


const styles = StyleSheet.create({
  container: { flex: 1 },
  topHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14 },
  backBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40 },

  summaryCard: { borderRadius: 18, borderWidth: 1, padding: 16, marginTop: 10 },
  planBadgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  proBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  proBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  planCycleText: { fontSize: 12, fontWeight: '600' },

  divider: { height: 1, marginVertical: 12 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  summaryText: { fontSize: 13, fontWeight: '500' },
  summaryValue: { fontSize: 14, fontWeight: '700' },
  totalLabel: { fontSize: 16, fontWeight: '800' },
  totalValueBrand: { fontSize: 24, fontWeight: '900' },

  sectionHeading: { fontSize: 16, fontWeight: '800' },
  officialUpiPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1 },

  upiAppListContainer: { gap: 10 },
  upiBrandCard: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5 },
  brandIconBox: { width: 44, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  upiBrandName: { fontSize: 14, fontWeight: '800' },
  upiBrandSub: { fontSize: 11, marginTop: 1 },
  radioButton: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, marginLeft: 12, justifyContent: 'center', alignItems: 'center' },
  radioInnerDot: { width: 12, height: 12, borderRadius: 6 },

  inputBoxCard: { borderRadius: 18, borderWidth: 1, padding: 16, marginTop: 6 },
  inputLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  inputFieldContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, marginTop: 6 },
  textInput: { flex: 1, fontSize: 14, fontWeight: '600' },

  primaryCtaBtn: { paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 24, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 4 },
  primaryCtaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  sslSecurityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 },
  sslSecurityText: { fontSize: 11 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.65)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  modalCard: { width: '100%', borderRadius: 24, borderWidth: 1, padding: 24, alignItems: 'center' },
  modalIconBox: { width: 72, height: 72, borderRadius: 36, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
  modalMessage: { fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  modalTxnBox: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  modalTxnLabel: { fontSize: 12, fontWeight: '600' },
  modalTxnValue: { fontSize: 12, fontWeight: '800' },
  modalCtaBtn: { width: '100%', paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 20 },
  modalCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' }
});

export default PaymentScreen;
