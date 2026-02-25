// App.js
import 'react-native-gesture-handler';
import React from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import AddTransactionScreen from './src/screens/AddTransactionScreen';
import TransactionListScreen from './src/screens/TransactionListScreen';
import TransactionDetailScreen from './src/screens/TransactionDetailScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ChartsScreen from './src/screens/ChartsScreen';
import BudgetsScreen from './src/screens/BudgetsScreen';
import GoalsScreen from './src/screens/GoalsScreen';
import RecurringScreen from './src/screens/RecurringScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import ExportScreen from './src/screens/ExportScreen';
import InsightsScreen from './src/screens/InsightsScreen';
import { COLORS } from './src/theme/theme';
import { MaterialIcons } from '@expo/vector-icons';

const Stack = createStackNavigator();

const Navigation = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 20, color: COLORS.primary, fontWeight: 'bold' }}>Booting Zen...</Text>
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.background, elevation: 0 },
        headerTitleStyle: { fontWeight: 'bold', color: COLORS.primary },
        headerTintColor: COLORS.primary,
        animationEnabled: false, // Disable animations for instant toggling
      }}
    >
      {!user ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: false }} />
        </>
      ) : (
        <>
          <Stack.Screen
            name="Dashboard"
            component={DashboardScreen}
            options={({ navigation }) => ({
              title: 'Paisaatracker',
              headerRight: () => (
                <TouchableOpacity
                  onPress={() => navigation.navigate('Profile')}
                  style={{ marginRight: 15 }}
                >
                  <MaterialIcons name="account-circle" size={28} color={COLORS.primary} />
                </TouchableOpacity>
              )
            })}
          />
          <Stack.Screen name="AddTransaction" component={AddTransactionScreen} options={{ title: 'Add Entry' }} />
          <Stack.Screen name="TransactionList" component={TransactionListScreen} options={{ title: 'History' }} />
          <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} options={{ title: 'Details', presentation: 'modal' }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Account Settings' }} />
          <Stack.Screen name="Charts" component={ChartsScreen} options={{ title: 'Analytics' }} />
          <Stack.Screen name="Budgets" component={BudgetsScreen} options={{ title: 'Monthly Budgets' }} />
          <Stack.Screen name="Goals" component={GoalsScreen} options={{ title: 'Savings Goals' }} />
          <Stack.Screen name="Recurring" component={RecurringScreen} options={{ title: 'Subscriptions' }} />
          <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: 'Data Reports' }} />
          <Stack.Screen name="Export" component={ExportScreen} options={{ title: 'Data Exports' }} />
          <Stack.Screen name="Insights" component={InsightsScreen} options={{ title: 'Zen AI Insights' }} />
        </>
      )}
    </Stack.Navigator>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <Navigation />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
