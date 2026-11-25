/**
 * @format
 */

// First, before any app code: supabase-js sets URL.protocol, which React Native's built-in URL does not allow.
import 'react-native-url-polyfill/auto';
import { AppRegistry } from 'react-native';
import App from './src/App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
