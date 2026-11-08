import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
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
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <ThemedNavigation />
      </SafeAreaProvider>
    </Provider>
  );
}
