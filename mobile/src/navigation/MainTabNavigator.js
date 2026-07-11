import React from 'react';
import { View, TouchableOpacity, StyleSheet, Text, Alert } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons, Feather, MaterialIcons } from '@expo/vector-icons';
import { COLORS } from '../theme/theme';

// Import Screens (we'll reuse your existing screens)
import DashboardScreen from '../screens/DashboardScreen';
import ChartsScreen from '../screens/ChartsScreen';
import BudgetPlanningScreen from '../screens/BudgetPlanningScreen';
import TransactionListScreen from '../screens/TransactionListScreen';
import WalletsScreen from '../screens/WalletsScreen';

const Tab = createBottomTabNavigator();

const FloatingAddButton = ({ children, onPress }) => (
    <TouchableOpacity
        style={styles.floatingButtonContainer}
        onPress={onPress}
        activeOpacity={0.8}
    >
        <View style={styles.floatingButton}>
            <MaterialIcons name="add" size={32} color="#FFFFFF" />
        </View>
    </TouchableOpacity>
);

const MainTabNavigator = ({ navigation }) => {
    return (
        <Tab.Navigator
            screenOptions={() => ({
                headerShown: false,
                tabBarShowLabel: true,
                tabBarStyle: {
                    ...styles.tabBar,
                    backgroundColor: global.isDarkMode ? '#1E2820' : '#FFFFFF',
                    borderTopColor: global.isDarkMode ? '#2E3830' : '#F0F0F0',
                },
                tabBarActiveTintColor: COLORS.primaryBlue,
                tabBarInactiveTintColor: COLORS.textMuted,
                tabBarLabelStyle: styles.tabBarLabel,
            })}
        >
            <Tab.Screen
                name="HomeTab"
                component={DashboardScreen}
                options={{
                    tabBarLabel: 'Home',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="grid-outline" size={22} color={color} />
                    ),
                }}
            />
            <Tab.Screen
                name="StatsTab"
                component={ChartsScreen}
                options={{
                    tabBarLabel: 'Stats',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="pie-chart-outline" size={24} color={color} />
                    ),
                }}
            />
            <Tab.Screen
                name="AddTab"
                component={View}
                options={{
                    tabBarLabel: '',
                    tabBarIcon: () => null,
                    tabBarButton: (props) => (
                        <FloatingAddButton
                            {...props}
                            onPress={() => navigation.navigate('AddTransaction')}
                        />
                    ),
                }}
            />
            <Tab.Screen
                name="WalletTab"
                component={WalletsScreen}
                options={{
                    tabBarLabel: 'Wallet',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="wallet-outline" size={24} color={color} />
                    ),
                    tabBarButton: (props) => (
                        <TouchableOpacity
                            {...props}
                            onPress={() =>
                                Alert.alert(
                                    '🚧 Under Development',
                                    'The Wallets feature is currently being built. Stay tuned for the next update!',
                                    [{ text: 'Got it', style: 'default' }]
                                )
                            }
                        />
                    ),
                }}
            />
            <Tab.Screen
                name="HistoryTab"
                component={TransactionListScreen}
                options={{
                    tabBarLabel: 'History',
                    tabBarIcon: ({ color, size }) => (
                        <MaterialIcons name="history" size={24} color={color} />
                    ),
                }}
            />
        </Tab.Navigator>
    );
};

const styles = StyleSheet.create({
    tabBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        elevation: 8,
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#F0F0F0',
        height: 70,
        paddingBottom: 10,
        paddingTop: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
    },
    tabBarLabel: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 4,
    },
    floatingButtonContainer: {
        top: -24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    floatingButton: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 8,
        borderWidth: 4,
        borderColor: '#FFFFFF',
    }
});

export default MainTabNavigator;
