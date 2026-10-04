// src/screens/BillingScreen.js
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
  Dimensions,
  Modal,
  DeviceEventEmitter
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Polygon, Text as SvgText, G } from 'react-native-svg';
import * as WebBrowser from 'expo-web-browser';
import api from '../api/api';
import { COLORS, DARK_COLORS } from '../theme/theme';
import * as SecureStore from 'expo-secure-store';

const { width } = Dimensions.get('window');

// Official NPCI UPI Logo Component matching user screenshot
const UpiLogoSvg = ({ width = 72, height = 26, isDark = false }) => (
  <Svg width={width} height={height} viewBox="0 0 90 32" fill="none">
    <SvgText
      x="0"
      y="24"
      fill={isDark ? '#FFFFFF' : '#475569'}
      fontSize="26"
      fontWeight="900"
      fontStyle="italic"
      letterSpacing="-1"
    >
      UPI
    </SvgText>
    {/* Indian Tri-color Overlapping Arrows */}
    <G transform="translate(52, 6)">
      <Polygon points="0,2 12,11 0,20" fill="#FF671F" />
      <Polygon points="6,2 18,11 6,20" fill="#046A38" />
    </G>
  </Svg>
);

// Distinct Graphical Logo Badges for each UPI App
const renderUpiBrandIcon = (id) => {
  if (id === 'gpay') {
    return (
      <View style={[styles.brandIconBox, { backgroundColor: '#4285F4' }]}>
        <Text style={[styles.brandIconText, { fontSize: 11 }]}>GPay</Text>
      </View>
    );
  }
  if (id === 'phonepe') {
    return (
      <View style={[styles.brandIconBox, { backgroundColor: '#5F259F' }]}>
        <Text style={[styles.brandIconText, { fontSize: 13 }]}>pe</Text>
      </View>
    );
  }
  if (id === 'paytm') {
    return (
      <View style={[styles.brandIconBox, { backgroundColor: '#00BAF2' }]}>
        <Text style={[styles.brandIconText, { fontSize: 10 }]}>Paytm</Text>
      </View>
    );
  }
  if (id === 'amazonpay') {
    return (
      <View style={[styles.brandIconBox, { backgroundColor: '#FF9900' }]}>
        <Text style={[styles.brandIconText, { fontSize: 9 }]}>amazon</Text>
      </View>
    );
  }
  if (id === 'bhim') {
    return (
      <View style={[styles.brandIconBox, { backgroundColor: '#00458C', paddingHorizontal: 2 }]}>
        <UpiLogoSvg width={30} height={14} isDark={true} />
      </View>
    );
  }
  return null;
};

// Master Supported UPI Apps Registry for Dynamic Device Detection
const MASTER_UPI_APPS = [
  { id: 'gpay', name: 'Google Pay', sub: 'Instant GPay Intent Pay', brandColor: '#4285F4', pkg: 'com.google.android.apps.nbu.paisa.user', scheme: 'gpay' },
  { id: 'phonepe', name: 'PhonePe', sub: 'Instant PhonePe App Pay', brandColor: '#5F259F', pkg: 'com.phonepe.app', scheme: 'phonepe' },
  { id: 'paytm', name: 'Paytm UPI', sub: 'Instant Paytm Wallet & UPI', brandColor: '#00BAF2', pkg: 'net.one97.paytm', scheme: 'paytm' },
  { id: 'amazonpay', name: 'Amazon Pay', sub: 'Instant Amazon Pay UPI', brandColor: '#FF9900', pkg: 'in.amazon.mShop.android.shopping', scheme: 'amazonpay' },
  { id: 'bhim', name: 'BHIM UPI', sub: 'Direct Bank Transfer via BHIM', brandColor: '#00458C', pkg: 'in.org.npci.upiapp', scheme: 'bhim' }
];

const BillingScreen = ({ navigation }) => {
  const [darkMode, setDarkMode] = useState(false);
  const [currentPlanId, setCurrentPlanId] = useState('free');
  const [plans, setPlans] = useState([]);
  const [installedUpiApps, setInstalledUpiApps] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [mainPaymentMethod, setMainPaymentMethod] = useState('upi'); // 'upi' | 'payu_web'
  const [selectedUpiApp, setSelectedUpiApp] = useState('gpay');
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [upiId, setUpiId] = useState('priyasharma@okaxis');

  // Payment Result Modal states
  const [paymentStatusModal, setPaymentStatusModal] = useState({
    visible: false,
    type: 'success', // 'success' | 'failure' | 'pending'
    title: '',
    message: '',
    paymentId: ''
  });

  const activeColors = darkMode ? DARK_COLORS : COLORS;

  useEffect(() => {
    SecureStore.getItemAsync('dark_mode_enabled').then(val => {
      if (val === 'true') setDarkMode(true);
    });
    detectInstalledUpiApps();
    fetchData();
    fetchPurchaseHistory();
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
        // Ignore unopenable apps
      }
    }

    const finalApps = detected.length > 0 ? detected : MASTER_UPI_APPS;
    setInstalledUpiApps(finalApps);
    if (finalApps.length > 0) {
      setSelectedUpiApp(finalApps[0].id);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [profileRes, plansRes] = await Promise.all([
        api.get('/auth/me').catch(() => ({ data: { success: false } })),
        api.get('/auth/public-plans').catch(() => ({ data: { success: false } }))
      ]);

      if (profileRes.data?.success && profileRes.data?.data) {
        setCurrentPlanId(profileRes.data.data.plan_id || 'free');
      }

      if (plansRes.data?.success && Array.isArray(plansRes.data?.data)) {
        const paidPlans = plansRes.data.data
          .filter(p => p.plan_id !== 'free')
          .sort((a, b) => (a.price || 0) - (b.price || 0));

        setPlans(paidPlans);

        if (paidPlans.length > 0) {
          const proPlan = paidPlans.find(p => p.plan_id === 'pro');
          setSelectedPlanId(proPlan ? proPlan.plan_id : paidPlans[0].plan_id);
        }
      }
    } catch (err) {
      console.log('[Fetch Data Error]:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentInitiated = async (paymentId) => {
    // Show Zomato/Swiggy style Verifying Payment modal
    setPaymentStatusModal({
      visible: true,
      type: 'verifying',
      title: 'Verifying Payment... ⏳',
      message: 'Connecting to bank & gateway. Please wait a moment while we confirm your payment status.',
      paymentId: paymentId
    });

    let attempts = 0;
    const maxAttempts = 6;
    const pollInterval = 1500; // 1.5s

    const pollStatus = async () => {
      attempts += 1;
      try {
        const res = await api.get(`/api/payments/${paymentId}/status`);
        const statusStr = (res.data?.status || 'pending').toLowerCase();

        if (statusStr === 'success' || statusStr === 'captured') {
          await fetchData();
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
          await fetchData();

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
        await fetchData();

        setPaymentStatusModal({
          visible: true,
          type: 'pending',
          title: 'Payment Initiated ⏳',
          message: 'Your payment request was sent. Please complete the prompt in your UPI app. Check Purchase History once completed!',
          paymentId: paymentId
        });
      }
    };

    setTimeout(pollStatus, 1000);
  };

  const selectedPlan = plans.find(p => p.plan_id === selectedPlanId) || plans[0] || {
    plan_id: 'pro',
    name: 'Pro Plan',
    price: 499,
    billing_cycle: 'yearly',
    features: ['Unlimited budgets', 'AI Insights', 'Export reports']
  };

  const planPrice = Number(selectedPlan.price) || 0;
  const gstAmount = Math.round(planPrice * 0.18);
  const grandTotal = planPrice + gstAmount;

  const handleSubscribe = async () => {
    if (!selectedPlan) return;
    setIsProcessing(true);

    try {
      const res = await api.post('/api/payments/buy-plan', {
        plan_id: selectedPlan.plan_id,
        gateway: 'payu',
        upi_app: selectedUpiApp
      });

      if (!res.data || !res.data.success) {
        Alert.alert('Checkout Error', res.data?.detail || 'Could not initiate checkout.');
        setIsProcessing(false);
        return;
      }

      const paymentId = res.data.payment_id;
      const checkoutUrl = res.data.redirect_url;
      const rawDeeplink = res.data.deeplink || res.data.raw_reference?.intentURIData;

      if (rawDeeplink) {
        let finalDeeplink = rawDeeplink;

        // Construct platform-specific intent deeplink per official PayU S2S documentation:
        // Android: intent://pay?<intentURIData>#Intent;scheme=upi;package=<package_name>;end
        // iOS: <scheme>://upi/pay?<intentURIData>
        if (!rawDeeplink.startsWith('intent://') && !rawDeeplink.startsWith('upi://') && !rawDeeplink.includes('://')) {
          const selectedAppObj = MASTER_UPI_APPS.find(a => a.id === selectedUpiApp) || MASTER_UPI_APPS[0];
          if (Platform.OS === 'android') {
            finalDeeplink = `intent://pay?${rawDeeplink}#Intent;scheme=upi;package=${selectedAppObj.pkg};end`;
          } else {
            finalDeeplink = `${selectedAppObj.scheme}://upi/pay?${rawDeeplink}`;
          }
        }

        try {
          const canOpen = await Linking.canOpenURL(finalDeeplink);
          if (canOpen) {
            await Linking.openURL(finalDeeplink);
            setTimeout(() => handlePaymentInitiated(paymentId), 2000);
            return;
          }
        } catch (linkErr) {
          console.log('[Deeplink Open Warning]:', linkErr.message);
        }

        // Fallback to PayU Web Checkout page if native app cannot be launched directly
        if (checkoutUrl) {
          await WebBrowser.openBrowserAsync(checkoutUrl, { modalEnabled: true });
          handlePaymentInitiated(paymentId);
        }
      } else if (checkoutUrl) {
        await WebBrowser.openBrowserAsync(checkoutUrl, { modalEnabled: true });
        handlePaymentInitiated(paymentId);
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

      {/* Top Navigation Header */}
      <View style={[styles.topHeader, { backgroundColor: activeColors.background }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.backBtn, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}
        >
          <Feather name="arrow-left" size={20} color={activeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: activeColors.text }]}>Subscription Plans</Text>
        <TouchableOpacity
          onPress={fetchData}
          style={[styles.backBtn, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}
        >
          <Feather name="refresh-cw" size={16} color={activeColors.textMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Pro Badge */}
        <View style={styles.heroBadgeBox}>
          <View style={[styles.proBadge, { backgroundColor: activeColors.primary }]}>
            <MaterialCommunityIcons name="lightning-bolt" size={14} color="#FFFFFF" />
            <Text style={styles.proBadgeText}>PAISATRACKER PRO</Text>
          </View>
        </View>

        {/* Hero Title & Subtitle */}
        <Text style={[styles.heroTitleMain, { color: activeColors.text }]}>
          Supercharge Your{'\n'}
          <Text style={{ color: activeColors.primary }}>Financial Journey</Text>
        </Text>
        <Text style={[styles.heroSubtitle, { color: activeColors.textMuted }]}>
          Unlock AI-powered insights, unlimited budgets, and advanced analytics to reach your goals faster.
        </Text>

        {/* Realtime Backend Plans */}
        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={activeColors.primary} />
            <Text style={{ marginTop: 12, color: activeColors.textMuted, fontSize: 13 }}>Fetching realtime backend plans...</Text>
          </View>
        ) : plans.length === 0 ? (
          <View style={{ paddingVertical: 30, alignItems: 'center' }}>
            <Text style={{ color: activeColors.textMuted }}>No active plans available at the moment.</Text>
          </View>
        ) : (
          plans.map((plan) => {
            const isSelected = selectedPlanId === plan.plan_id;
            const isCurrent = currentPlanId.toLowerCase() === plan.plan_id.toLowerCase();
            const isBestValue = plan.plan_id === 'pro';

            return (
              <TouchableOpacity
                key={plan.plan_id}
                activeOpacity={0.9}
                style={[
                  styles.planCard,
                  {
                    backgroundColor: activeColors.card,
                    borderColor: isSelected ? activeColors.primary : activeColors.border,
                    borderWidth: isSelected ? 2 : 1
                  }
                ]}
                onPress={() => setSelectedPlanId(plan.plan_id)}
              >
                {isBestValue && (
                  <View style={[styles.popularBadge, { backgroundColor: activeColors.primary }]}>
                    <Text style={styles.popularBadgeText}>🔥 Most Popular · Best Value</Text>
                  </View>
                )}

                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.planCardTitle, { color: activeColors.text }]}>{plan.name}</Text>
                    {isCurrent ? (
                      <View style={[styles.savingsPill, { backgroundColor: 'rgba(42, 187, 140, 0.15)' }]}>
                        <Text style={[styles.savingsPillText, { color: activeColors.primary }]}>Active Current Subscription</Text>
                      </View>
                    ) : (
                      <Text style={[styles.planCardSub, { color: activeColors.textMuted }]}>
                        Billed {plan.billing_cycle || 'yearly'}
                      </Text>
                    )}
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <View style={styles.priceRowBig}>
                      <Text style={[styles.currencySymbol, { color: activeColors.text }]}>₹</Text>
                      <Text style={[styles.priceBig, { color: activeColors.text }]}>{plan.price?.toLocaleString()}</Text>
                    </View>
                    <Text style={[styles.priceCycleLabel, { color: activeColors.textMuted }]}>
                      /{plan.billing_cycle === 'monthly' ? 'month' : 'year'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.radioButton,
                      { borderColor: isSelected ? activeColors.primary : activeColors.textMuted }
                    ]}
                  >
                    {isSelected && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
                  </View>
                </View>

                <View style={[styles.divider, { backgroundColor: activeColors.border }]} />

                <View style={styles.featureList}>
                  {Array.isArray(plan.features) && plan.features.map((feat, idx) => (
                    <View key={idx} style={styles.bulletRow}>
                      <Ionicons name="checkmark-circle" size={18} color={activeColors.primary} />
                      <Text style={[styles.bulletText, { color: activeColors.text }]}>{feat}</Text>
                    </View>
                  ))}
                </View>
              </TouchableOpacity>
            );
          })
        )}

        {/* What's Included Grid */}
        <Text style={[styles.sectionHeading, { color: activeColors.text }]}>What's Included</Text>

        <View style={styles.gridContainer}>
          <View style={[styles.gridTile, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View style={[styles.tileIconBox, { backgroundColor: 'rgba(42, 187, 140, 0.12)' }]}>
              <Feather name="code" size={18} color={activeColors.primary} />
            </View>
            <Text style={[styles.tileTitle, { color: activeColors.text }]}>AI Insights</Text>
            <Text style={[styles.tileSub, { color: activeColors.textMuted }]}>Smart spending predictions & advice</Text>
          </View>

          <View style={[styles.gridTile, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View style={[styles.tileIconBox, { backgroundColor: 'rgba(133, 173, 200, 0.15)' }]}>
              <Feather name="bar-chart-2" size={18} color="#85ADC8" />
            </View>
            <Text style={[styles.tileTitle, { color: activeColors.text }]}>Advanced Stats</Text>
            <Text style={[styles.tileSub, { color: activeColors.textMuted }]}>Deep analytics with trend reports</Text>
          </View>

          <View style={[styles.gridTile, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View style={[styles.tileIconBox, { backgroundColor: 'rgba(131, 182, 146, 0.15)' }]}>
              <Feather name="target" size={18} color="#83B692" />
            </View>
            <Text style={[styles.tileTitle, { color: activeColors.text }]}>Unlimited Goals</Text>
            <Text style={[styles.tileSub, { color: activeColors.textMuted }]}>Set & track as many goals as you need</Text>
          </View>

          <View style={[styles.gridTile, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View style={[styles.tileIconBox, { backgroundColor: 'rgba(232, 141, 103, 0.15)' }]}>
              <Feather name="file-text" size={18} color="#E88D67" />
            </View>
            <Text style={[styles.tileTitle, { color: activeColors.text }]}>Export Reports</Text>
            <Text style={[styles.tileSub, { color: activeColors.textMuted }]}>PDF & CSV export for all data</Text>
          </View>

          <View style={[styles.gridTile, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View style={[styles.tileIconBox, { backgroundColor: 'rgba(243, 201, 105, 0.15)' }]}>
              <Feather name="bell" size={18} color="#F3C969" />
            </View>
            <Text style={[styles.tileTitle, { color: activeColors.text }]}>Smart Alerts</Text>
            <Text style={[styles.tileSub, { color: activeColors.textMuted }]}>Custom budget & bill reminders</Text>
          </View>

          <View style={[styles.gridTile, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
            <View style={[styles.tileIconBox, { backgroundColor: 'rgba(226, 125, 96, 0.15)' }]}>
              <Feather name="shield" size={18} color="#E27D60" />
            </View>
            <Text style={[styles.tileTitle, { color: activeColors.text }]}>Priority Support</Text>
            <Text style={[styles.tileSub, { color: activeColors.textMuted }]}>24/7 dedicated support access</Text>
          </View>
        </View>

        {/* Payment Method Choice Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 12 }}>
          <Text style={[styles.sectionHeading, { marginTop: 0, marginBottom: 0, color: activeColors.text }]}>Payment Method</Text>
          <View style={[styles.officialUpiPill, { backgroundColor: darkMode ? '#2C3530' : '#FFFFFF', borderColor: activeColors.border }]}>
            <UpiLogoSvg width={60} height={20} isDark={darkMode} />
          </View>
        </View>

        {/* Primary Payment Method Selection Cards */}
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
                setSelectedUpiApp('gpay');
              }
            }}
          >
            <View style={[styles.brandIconBox, { backgroundColor: darkMode ? '#2C3530' : '#F0FDF4', width: 50 }]}>
              <UpiLogoSvg width={46} height={16} isDark={darkMode} />
            </View>

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.upiBrandName, { color: activeColors.text }]}>UPI Instant Payment</Text>
              <Text style={[styles.upiBrandSub, { color: activeColors.textMuted }]}>Instant S2S Deeplink via Installed Apps</Text>
            </View>

            <View style={[styles.radioButton, { borderColor: mainPaymentMethod === 'upi' ? activeColors.primary : activeColors.textMuted }]}>
              {mainPaymentMethod === 'upi' && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
            </View>
          </TouchableOpacity>

          {/* Card 2: PayU Hosted Checkout */}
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
            <View style={[styles.brandIconBox, { backgroundColor: '#10B981', width: 50 }]}>
              <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>PayU</Text>
            </View>

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.upiBrandName, { color: activeColors.text }]}>PayU Hosted Checkout</Text>
              <Text style={[styles.upiBrandSub, { color: activeColors.textMuted }]}>Cards, NetBanking, Wallets & Web Checkout</Text>
            </View>

            <View style={[styles.radioButton, { borderColor: mainPaymentMethod === 'payu_web' ? activeColors.primary : activeColors.textMuted }]}>
              {mainPaymentMethod === 'payu_web' && <View style={[styles.radioInnerDot, { backgroundColor: activeColors.primary }]} />}
            </View>
          </TouchableOpacity>
        </View>

        {/* Expandable Installed UPI Apps Sub-List (Only visible when mainPaymentMethod === 'upi') */}
        {mainPaymentMethod === 'upi' && (
          <View style={[styles.inputBoxCard, { backgroundColor: activeColors.card, borderColor: activeColors.border, marginBottom: 16 }]}>
            <Text style={[styles.inputLabel, { color: activeColors.textMuted, marginBottom: 8 }]}>
              Select Installed UPI App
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

            <Text style={[styles.inputLabel, { color: activeColors.textMuted, marginTop: 14 }]}>Or Enter VPA / UPI ID</Text>
            <View style={[styles.inputFieldContainer, { backgroundColor: darkMode ? '#2C3530' : '#F0EFEB' }]}>
              <TextInput
                style={[styles.textInput, { color: activeColors.text }]}
                value={upiId}
                onChangeText={setUpiId}
                placeholder="username@upi"
                placeholderTextColor={activeColors.textMuted}
              />
              <Feather name="at-sign" size={16} color={activeColors.textMuted} />
            </View>
          </View>
        )}

        {/* Order Summary Card */}
        <Text style={[styles.sectionHeading, { color: activeColors.text }]}>Order Summary</Text>

        <View style={[styles.orderSummaryCard, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryText, { color: activeColors.textMuted }]}>
              {selectedPlan?.name || 'Selected Plan'}
            </Text>
            <Text style={[styles.summaryValue, { color: activeColors.text }]}>₹{planPrice.toLocaleString()}</Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={[styles.summaryText, { color: activeColors.textMuted }]}>GST (18%)</Text>
            <Text style={[styles.summaryValue, { color: activeColors.text }]}>₹{gstAmount.toLocaleString()}</Text>
          </View>

          <View style={[styles.divider, { backgroundColor: activeColors.border }]} />

          <View style={[styles.summaryRow, { marginTop: 4 }]}>
            <Text style={[styles.totalLabel, { color: activeColors.text }]}>Total Today</Text>
            <Text style={[styles.totalValueBrand, { color: activeColors.primary }]}>₹{grandTotal.toLocaleString()}</Text>
          </View>
        </View>

        {/* Primary Action Button */}
        <TouchableOpacity
          disabled={isProcessing}
          style={[styles.primaryCtaBtn, { backgroundColor: activeColors.primary, shadowColor: activeColors.primary }]}
          onPress={handleSubscribe}
        >
          {isProcessing ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.primaryCtaText}>
              Subscribe to {selectedPlan?.name || 'Plan'} — ₹{grandTotal.toLocaleString()}
            </Text>
          )}
        </TouchableOpacity>

        {/* Footer */}
        <Text style={[styles.footerSubtext, { color: activeColors.textMuted }]}>
          7-day free trial · Cancel anytime · No hidden charges
        </Text>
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
        onRequestClose={() => setPaymentStatusModal(prev => ({ ...prev, visible: false }))}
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
                <Text style={[styles.modalTxnLabel, { color: activeColors.textMuted }]}>Payment Ref ID:</Text>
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
                onPress={() => setPaymentStatusModal(prev => ({ ...prev, visible: false }))}
              >
                <Text style={styles.modalCtaText}>
                  {paymentStatusModal.type === 'success' ? 'Great, Done!' : 'Close'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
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
  heroBadgeBox: { alignItems: 'center', marginTop: 8 },
  proBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  proBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  heroTitleMain: { fontSize: 28, fontWeight: '900', textAlign: 'center', marginTop: 14, lineHeight: 34 },
  heroSubtitle: { fontSize: 13, textAlign: 'center', marginTop: 8, paddingHorizontal: 20, lineHeight: 19 },

  // Plan Cards
  planCard: { borderRadius: 20, padding: 18, marginTop: 16, position: 'relative' },
  popularBadge: { position: 'absolute', top: -12, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  popularBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planCardTitle: { fontSize: 18, fontWeight: '800' },
  planCardSub: { fontSize: 12, marginTop: 2 },
  savingsPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, alignSelf: 'flex-start', marginTop: 4 },
  savingsPillText: { fontSize: 10, fontWeight: '800' },
  priceRowBig: { flexDirection: 'row', alignItems: 'baseline' },
  currencySymbol: { fontSize: 16, fontWeight: '800' },
  priceBig: { fontSize: 28, fontWeight: '900' },
  priceCycleLabel: { fontSize: 11, marginTop: -2 },
  radioButton: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, marginLeft: 12, justifyContent: 'center', alignItems: 'center' },
  radioInnerDot: { width: 12, height: 12, borderRadius: 6 },
  divider: { height: 1, marginVertical: 14 },
  featureList: { gap: 8 },
  bulletRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bulletText: { fontSize: 13, fontWeight: '600' },

  // Grid
  sectionHeading: { fontSize: 16, fontWeight: '800', marginTop: 24, marginBottom: 12 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridTile: { width: (width - 50) / 2, borderRadius: 16, padding: 14, borderWidth: 1 },
  tileIconBox: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  tileTitle: { fontSize: 14, fontWeight: '800' },
  tileSub: { fontSize: 11, marginTop: 2, lineHeight: 15 },

  // Official UPI Badge & Banner
  officialUpiPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1 },
  inputBoxCard: { borderRadius: 18, borderWidth: 1, padding: 16, marginTop: 6 },
  upiHeaderBanner: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  upiLogoBox: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10 },
  upiHeaderTitle: { fontSize: 14, fontWeight: '800' },
  upiHeaderSub: { fontSize: 11 },
  inputLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  inputFieldContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, marginTop: 6 },
  textInput: { flex: 1, fontSize: 14, fontWeight: '600' },

  // Brand Logo Cards
  upiAppListContainer: { gap: 10 },
  upiBrandCard: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5 },
  brandIconBox: { width: 44, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  brandIconText: { color: '#FFFFFF', fontWeight: '900', letterSpacing: -0.3 },
  upiBrandName: { fontSize: 14, fontWeight: '800' },
  upiBrandSub: { fontSize: 11, marginTop: 1 },

  // Summary Card
  orderSummaryCard: { borderRadius: 18, borderWidth: 1, padding: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  summaryText: { fontSize: 13, fontWeight: '500' },
  summaryValue: { fontSize: 14, fontWeight: '700' },
  totalLabel: { fontSize: 16, fontWeight: '800' },
  totalValueBrand: { fontSize: 24, fontWeight: '900' },

  // CTA Button
  primaryCtaBtn: { paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 20, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 4 },
  primaryCtaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  footerSubtext: { fontSize: 12, textAlign: 'center', marginTop: 12 },
  sslSecurityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  sslSecurityText: { fontSize: 11 },

  // Purchase History Styles
  emptyHistoryCard: { padding: 20, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  emptyHistoryText: { fontSize: 13, marginTop: 8 },
  historyCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 10 },
  historyRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historyOrderId: { fontSize: 14, fontWeight: '800' },
  historyDate: { fontSize: 11, marginTop: 2 },
  historyStatusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  historyStatusText: { fontSize: 11, fontWeight: '800' },
  historyRowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historySubDetail: { fontSize: 11, fontWeight: '500' },
  historyAmount: { fontSize: 16, fontWeight: '900' },

  // Status Modal Overlay Styles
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

export default BillingScreen;
