#!/bin/sh
# Lets Expo choose package versions that match the SDK.
set -e
npm install
npx expo install expo-router react react-native react-native-screens react-native-safe-area-context \
  expo-linking expo-constants expo-status-bar expo-font @expo-google-fonts/manrope react-native-svg expo-linear-gradient \
  @supabase/supabase-js @react-native-async-storage/async-storage expo-secure-store react-native-url-polyfill \
  expo-document-picker expo-file-system expo-sharing expo-clipboard
npm install --save-dev typescript @types/react
npx expo-doctor
