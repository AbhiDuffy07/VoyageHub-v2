import { Alert, Linking } from 'react-native';
import { isHttpsUrl } from './catalogue/validate';

/** Opens an https page in the browser. Anything else is refused; a failure is told to the user, not swallowed. */
export async function openLink(url: string): Promise<void> {
  if (!isHttpsUrl(url)) {
    Alert.alert("Can't open this link", 'It is not a secure web address.');
    return;
  }
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn't open the link", 'Check that a web browser is installed, then try again.');
  }
}
