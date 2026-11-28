import { View, type ViewProps } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface GlassViewProps extends ViewProps {
  /** light: labels and buttons on a photo. ink: the City info bar, the onboarding panel, the Trip title bar. */
  tone?: 'light' | 'ink';
  radius?: 'sm' | 'md' | 'card' | 'photo' | 'pill';
}

// shortcut: the glass is the token's translucent fill only. DESIGN.md also asks for a 20dp blur (`glass-blur`),
// which needs a native blur library; add one if the plain fill reads badly over busy photos.
/** Words that sit on a photo go on glass (DESIGN.md "Glass and photo"). */
export function GlassView({ tone = 'light', radius = 'card', style, ...rest }: GlassViewProps) {
  const { colors, rounded } = useTheme();
  const backgroundColor = tone === 'ink' ? colors.glassInk : colors.glass;
  return <View style={[{ backgroundColor, borderRadius: rounded[radius] }, style]} {...rest} />;
}
