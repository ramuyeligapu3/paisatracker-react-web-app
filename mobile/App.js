import 'react-native-gesture-handler';
import React from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StatusBar, DeviceEventEmitter, StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';



import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { AppLockProvider, useAppLock } from './src/context/AppLockContext';
import AppLockScreen from './src/screens/AppLockScreen';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import MainTabNavigator from './src/navigation/MainTabNavigator';
import AddTransactionScreen from './src/screens/AddTransactionScreen';
import TransactionListScreen from './src/screens/TransactionListScreen';
import TransactionDetailScreen from './src/screens/TransactionDetailScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ChartsScreen from './src/screens/ChartsScreen';
import AnalystSuiteScreen from './src/screens/AnalystSuiteScreen';
import BudgetsScreen from './src/screens/BudgetsScreen';
import BudgetPlanningScreen from './src/screens/BudgetPlanningScreen';
import GoalsScreen from './src/screens/GoalsScreen';
import RecurringScreen from './src/screens/RecurringScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import ExportScreen from './src/screens/ExportScreen';
import InsightsScreen from './src/screens/InsightsScreen';
import PersonalInfoScreen from './src/screens/PersonalInfoScreen';
import SecurityPrivacyScreen from './src/screens/SecurityPrivacyScreen';
import ChangePasswordScreen from './src/screens/ChangePasswordScreen';
import CategoryDetailScreen from './src/screens/CategoryDetailScreen';
import WalletsScreen from './src/screens/WalletsScreen';
import SmsInboxScreen from './src/screens/SmsInboxScreen';
import NotificationCenterScreen from './src/screens/NotificationCenterScreen';
import AiAssistantScreen from './src/screens/AiAssistantScreen';
import BillingScreen from './src/screens/BillingScreen';
import PaymentScreen from './src/screens/PaymentScreen';
import { COLORS } from './src/theme/theme';
import { MaterialIcons } from '@expo/vector-icons';
let messaging = null;
try {
  messaging = require('@react-native-firebase/messaging').default;
} catch (e) {
  console.warn('[Notification] Firebase messaging not available on this platform/client.');
}

// Register background message handler
if (messaging) {
  messaging().setBackgroundMessageHandler(async remoteMessage => {
    console.log('[Notification] Message handled in the background:', remoteMessage);
  });
}

const Stack = createStackNavigator();

const Navigation = () => {
  const { user, loading } = useAuth();
  const { requirePassword } = useAppLock();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 20, color: COLORS.primary, fontWeight: 'bold' }}>Paisaa Tracker...</Text>
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.background, elevation: 0 },
        headerTitleStyle: { fontWeight: 'bold', color: COLORS.primary },
        headerTintColor: COLORS.primary,
        animationEnabled: false,
        cardStyle: { backgroundColor: COLORS.background },
      }}
    >
      {!user || requirePassword ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: false }} />
        </>
      ) : (
        <>
          <Stack.Screen
            name="MainTabs"
            component={MainTabNavigator}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="AddTransaction" component={AddTransactionScreen} options={{ headerShown: false }} />
          <Stack.Screen name="TransactionList" component={TransactionListScreen} options={{ headerShown: false }} />
          <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} options={{ headerShown: false, presentation: 'modal' }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Charts" component={ChartsScreen} options={{ title: 'Analytics' }} />
          <Stack.Screen name="AnalystSuite" component={AnalystSuiteScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Budgets" component={BudgetsScreen} options={{ title: 'Monthly Budgets' }} />
          <Stack.Screen name="BudgetPlanning" component={BudgetPlanningScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Goals" component={GoalsScreen} options={{ title: 'Savings Goals' }} />
          <Stack.Screen name="Recurring" component={RecurringScreen} options={{ title: 'Subscriptions' }} />
          <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: 'Data Reports' }} />
          <Stack.Screen name="Export" component={ExportScreen} options={{ title: 'Data Exports' }} />
          <Stack.Screen name="Insights" component={InsightsScreen} options={{ headerShown: false }} />
          <Stack.Screen name="PersonalInfo" component={PersonalInfoScreen} options={{ headerShown: false }} />
          <Stack.Screen name="SecurityPrivacy" component={SecurityPrivacyScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={{ headerShown: false }} />
          <Stack.Screen name="CategoryDetail" component={CategoryDetailScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Wallets" component={WalletsScreen} options={{ headerShown: false }} />
          <Stack.Screen name="SmsInbox" component={SmsInboxScreen} options={{ headerShown: false }} />
          <Stack.Screen name="NotificationCenter" component={NotificationCenterScreen} options={{ headerShown: false }} />
          <Stack.Screen name="AiAssistant" component={AiAssistantScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Billing" component={BillingScreen} options={{ headerShown: false }} />
          <Stack.Screen name="PaymentScreen" component={PaymentScreen} options={{ headerShown: false }} />
        </>
      )}
    </Stack.Navigator>
  );
};

// Gate component: shows lock screen overlay on top without unmounting navigation stack
const AppLockGate = ({ children }) => {
  const { isLocked } = useAppLock();
  return (
    <View style={{ flex: 1 }}>
      {children}
      {isLocked && (
        <View style={StyleSheet.absoluteFill}>
          <AppLockScreen />
        </View>
      )}
    </View>
  );
};

export default function App() {
  const [darkMode, setDarkMode] = React.useState(false);

  React.useEffect(() => {
    // Load persisted preference
    SecureStore.getItemAsync('dark_mode_enabled').then(val => {
      const isDark = val === 'true';
      setDarkMode(isDark);
      global.isDarkMode = isDark;
    });

    // Listen for changes
    const sub = DeviceEventEmitter.addListener('dark_mode_changed', (val) => {
      setDarkMode(val);
      global.isDarkMode = val;
    });

    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar
          barStyle={darkMode ? "light-content" : "dark-content"}
          backgroundColor={darkMode ? "#1A1F1C" : "#F5F6F8"}
          translucent={false}
        />
        <AuthProvider>
          <NotificationProvider>
            <AppLockProvider>
              <AppLockGate>
                <NavigationContainer
                  key={darkMode ? 'dark' : 'light'}
                  theme={darkMode ? {
                    ...DarkTheme,
                    colors: {
                      ...DarkTheme.colors,
                      background: '#1A1F1C',
                      card: '#242B27',
                      text: '#E1E8E4',
                      border: '#323E37',
                    }
                  } : DefaultTheme}
                >
                  <Navigation />
                </NavigationContainer>
              </AppLockGate>
            </AppLockProvider>
          </NotificationProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
