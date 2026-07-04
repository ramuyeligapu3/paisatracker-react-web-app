// src/theme/theme.js

export const COLORS = {
    primary: '#2ABB8C', // Brand Teal
    primaryHover: '#23A67B',
    secondary: '#D6CFC1', // Warm Sand/Wheat
    accent: '#E88D67', // Soft Terracotta/Coral
    accentHover: '#D07B55',
    success: '#83B692', // Soft Green
    danger: '#E27D60', // Soft Red
    warning: '#F3C969', // Warm Yellow
    info: '#85ADC8', // Muted Blue

    get background() { return global.isDarkMode ? '#1A1F1C' : '#F7F6F2'; }, // Warm Eggshell
    get card() { return global.isDarkMode ? '#242B27' : '#FFFFFF'; },
    get surfaceHover() { return global.isDarkMode ? '#2C3530' : '#F0EFEB'; },
    get surfaceVariant() { return global.isDarkMode ? '#2C3530' : '#F0EFEB'; },
    get glass() { return global.isDarkMode ? 'rgba(36, 43, 39, 0.7)' : 'rgba(255, 255, 255, 0.7)'; },
    primaryGlass: 'rgba(78, 122, 94, 0.1)',

    get text() { return global.isDarkMode ? '#E1E8E4' : '#1E232C'; }, // Darker text for titles
    get textMuted() { return global.isDarkMode ? '#8BA094' : '#8391A1'; }, // Muted text for subtitles

    get border() { return global.isDarkMode ? '#323E37' : '#E8ECF4'; },
    get shadow() { return global.isDarkMode ? '#000000' : 'rgba(0, 0, 0, 0.05)'; },

    // Dashboard specific colors
    primaryBlue: '#2ABB8C', // Updated to Brand Teal
    primaryLight: '#E6F8F0', // Light teal background
    btnLight: '#F2FAF7',

    // Transaction Icon Colors
    iconBgOrange: '#FFF0E6',
    iconFgOrange: '#FF8A33',
    iconBgGreen: '#E6F8F0',
    iconFgGreen: '#00C853',
    iconBgPurple: '#F4E6FF',
    iconFgPurple: '#A433FF',
    iconBgBlue: '#E6EEFF',
    iconFgBlue: '#3366FF',
    iconBgGray: '#F5F5F5',
    iconFgGray: '#808080',
};

export const DARK_COLORS = {
    primary: '#4E7A5E',
    secondary: '#D6CFC1',
    accent: '#E88D67',
    success: '#83B692',
    danger: '#E27D60',

    background: '#1A1F1C', // Deep Forest Green
    card: '#242B27', // Dark Sage
    surfaceHover: '#2C3530',

    text: '#E1E8E4', // Soft Sage White
    textMuted: '#8BA094', // Medium Sage

    border: '#323E37',
    shadow: '#000000',
};

export const SPACING = {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
};

export const BORDER_RADIUS = {
    sm: 8,
    md: 16,
    lg: 20,
    pill: 50,
};

export const SHADOWS = {
    card: {
        elevation: 5,
    },
};
