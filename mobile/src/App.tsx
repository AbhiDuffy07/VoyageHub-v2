import { NavigationContainer } from '@react-navigation/native';
import { useEffect } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { startAuthListener } from './features/auth/authListener';
import { loadPreferences } from './features/profile/preferences';
import { navTheme } from './navigation/navTheme';
import { RootNavigator } from './navigation/RootNavigator';
import { store } from './store';
import { useTheme } from './theme/useTheme';

function ThemedNavigation() {
  const theme = useTheme();
  return (
    <NavigationContainer theme={navTheme(theme)}>
      <StatusBar barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  useEffect(() => startAuthListener(store.dispatch), []);
  useEffect(() => {
    loadPreferences(store.dispatch);
  }, []);
  return (
    <GestureHandlerRootView style={styles.root}>
      <Provider store={store}>
        <SafeAreaProvider>
          <ThemedNavigation />
        </SafeAreaProvider>
      </Provider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
