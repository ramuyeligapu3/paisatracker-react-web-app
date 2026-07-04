import { StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';

global.isDarkMode = false;

// Preload the preference synchronously/immediately
SecureStore.getItemAsync('dark_mode_enabled').then(val => {
  global.isDarkMode = val === 'true';
}).catch(() => {});

const originalCreate = StyleSheet.create;

function resolveDarkColor(prop, val) {
  if (typeof val !== 'string') return val;
  const cleanVal = val.trim().toLowerCase();
  
  // Background mappings
  if (
    cleanVal === '#f7f6f2' || 
    cleanVal === '#f9fafb' || 
    cleanVal === '#f8fafc' || 
    cleanVal === '#f5f6f8' || 
    cleanVal === '#f7f8f9' || 
    cleanVal === '#f1f5f9' ||
    cleanVal === '#f7f7f7' ||
    cleanVal === '#f9fafc' ||
    cleanVal === '#f8fbff'
  ) {
    return '#1A1F1C';
  }
  
  // Card/surface mappings
  if (cleanVal === '#ffffff') {
    return '#242B27';
  }
  
  // Text mappings
  if (
    cleanVal === '#1e232c' || 
    cleanVal === '#111827' || 
    cleanVal === '#1f2937' || 
    cleanVal === '#0f172a' ||
    cleanVal === '#1c1917' ||
    cleanVal === '#000000' ||
    cleanVal === '#333333' ||
    cleanVal === '#1e293b' ||
    cleanVal === '#334155'
  ) {
    return '#E1E8E4';
  }
  
  // Text Muted mappings
  if (
    cleanVal === '#8391a1' || 
    cleanVal === '#6b7280' || 
    cleanVal === '#9ca3af' || 
    cleanVal === '#808080' || 
    cleanVal === '#4b5563' ||
    cleanVal === '#475569' ||
    cleanVal === '#666666' ||
    cleanVal === '#64748b' ||
    cleanVal === '#94a3b8'
  ) {
    return '#8BA094';
  }
  
  // Border mappings
  if (
    prop && prop.toLowerCase().includes('border') && 
    (cleanVal === '#f1f5f9' || cleanVal === '#f8fafc' || cleanVal === '#f3f4f6' || cleanVal === '#e5e7eb' || cleanVal === '#e8ecf4' || cleanVal === '#e2e8f0')
  ) {
    return '#323E37';
  }

  if (
    cleanVal === '#e8ecf4' || 
    cleanVal === '#f3f4f6' || 
    cleanVal === '#e5e7eb' || 
    cleanVal === '#f2f2f2' ||
    cleanVal === '#e2e8f0' ||
    cleanVal === '#dddddd' ||
    cleanVal === '#cccccc' ||
    cleanVal === '#f1f5f9'
  ) {
    return '#323E37';
  }
  
  if (cleanVal === '#fefffe' || cleanVal === '#fcfcfc') {
    return '#242B27';
  }
  
  return val;
}

StyleSheet.create = (stylesObj) => {
  const result = originalCreate(stylesObj);
  const dynamicResult = {};
  
  for (const key in result) {
    const style = result[key];
    Object.defineProperty(dynamicResult, key, {
      get() {
        if (!style || typeof style !== 'object') return style;
        
        const resolvedStyle = {};
        for (const prop in style) {
          const val = style[prop];
          Object.defineProperty(resolvedStyle, prop, {
            get() {
              return global.isDarkMode ? resolveDarkColor(prop, val) : val;
            },
            enumerable: true,
            configurable: true
          });
        }
        return resolvedStyle;
      },
      enumerable: true,
      configurable: true
    });
  }
  return dynamicResult;
};
