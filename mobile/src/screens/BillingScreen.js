// src/screens/BillingScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Dimensions,
  DeviceEventEmitter
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import api from '../api/api';
import { COLORS, DARK_COLORS } from '../theme/theme';
import * as SecureStore from 'expo-secure-store';

const { width } = Dimensions.get('window');

const BillingScreen = ({ navigation }) => {
  const [darkMode, setDarkMode] = useState(false);
  const [currentPlanId, setCurrentPlanId] = useState('free');
  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [loading, setLoading] = useState(true);

  const activeColors = darkMode ? DARK_COLORS : COLORS;

  useEffect(() => {
    SecureStore.getItemAsync('dark_mode_enabled').then(val => {
      if (val === 'true') setDarkMode(true);
    });
    fetchData();

    const sub = DeviceEventEmitter.addListener('refresh_profile', fetchData);
    return () => sub.remove();
  }, []);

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

  const selectedPlan = plans.find(p => p.plan_id === selectedPlanId) || plans[0] || {
    plan_id: 'pro',
    name: 'Pro Plan',
    price: 499,
    billing_cycle: 'yearly',
    features: ['Unlimited budgets', 'AI Insights', 'Export reports']
  };

  const handleProceedToBuy = (targetPlan) => {
    const planToBuy = targetPlan || selectedPlan;
    navigation.navigate('PaymentScreen', { selectedPlan: planToBuy });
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
        <Text style={[styles.headerTitle, { color: activeColors.text }]}>Subscription Plans</Text>
        <TouchableOpacity
          onPress={fetchData}
          style={[styles.backBtn, { backgroundColor: activeColors.card, borderColor: activeColors.border }]}
        >
          <Feather name="refresh-cw" size={16} color={activeColors.textMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Hero Pro Badge */}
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

        {/* Subscription Plans */}
        {loading ? (
          <View style={{ paddingVertical: 50, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={activeColors.primary} />
            <Text style={{ marginTop: 12, color: activeColors.textMuted, fontSize: 13 }}>Fetching subscription plans...</Text>
          </View>
        ) : plans.length === 0 ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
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
                        <Text style={[styles.savingsPillText, { color: activeColors.primary }]}>Active Subscription</Text>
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

                {/* Direct Buy Plan Action Button inside Card */}
                {!isCurrent && (
                  <TouchableOpacity
                    style={[styles.cardBuyBtn, { backgroundColor: activeColors.primary }]}
                    onPress={() => handleProceedToBuy(plan)}
                  >
                    <Text style={styles.cardBuyBtnText}>
                      Buy {plan.name} — ₹{plan.price?.toLocaleString()}
                    </Text>
                    <Feather name="arrow-right" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })
        )}

        {/* Primary Bottom Action Button */}
        {selectedPlan && (
          <TouchableOpacity
            style={[styles.primaryCtaBtn, { backgroundColor: activeColors.primary, shadowColor: activeColors.primary }]}
            onPress={() => handleProceedToBuy(selectedPlan)}
          >
            <Text style={styles.primaryCtaText}>
              Buy {selectedPlan.name || 'Plan'} — ₹{selectedPlan.price?.toLocaleString()}
            </Text>
            <Feather name="arrow-right" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        )}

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
  planCard: { borderRadius: 20, padding: 18, marginTop: 18, position: 'relative' },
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

  cardBuyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, marginTop: 16 },
  cardBuyBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  primaryCtaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderRadius: 16, marginTop: 24, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 4 },
  primaryCtaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  footerSubtext: { fontSize: 12, textAlign: 'center', marginTop: 14 },
  sslSecurityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  sslSecurityText: { fontSize: 11 }
});

export default BillingScreen;
