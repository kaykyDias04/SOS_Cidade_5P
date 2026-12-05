import { Platform } from 'react-native';

if (Platform.OS === 'web') {
  const RN = require('react-native');
  if (!RN.codegenNativeComponent) {
    RN.codegenNativeComponent = () => {};
  }
  if (!RN.codegenNativeCommands) {
    RN.codegenNativeCommands = () => ({});
  }
  if (RN.UIManager) {
    if (!RN.UIManager.hasViewManagerConfig) {
      RN.UIManager.hasViewManagerConfig = () => false;
    }
    if (RN.UIManager.default && !RN.UIManager.default.hasViewManagerConfig) {
      RN.UIManager.default.hasViewManagerConfig = () => false;
    }
    if (!RN.UIManager.default) {
      try {
        RN.UIManager.default = RN.UIManager;
      } catch (e) {

      }
    }
  }
}

import 'expo-router/entry';
