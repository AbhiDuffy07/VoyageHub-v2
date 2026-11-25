import { Pressable } from 'react-native';
import type { Credit } from '../services/catalogue/types';
import { openLink } from '../services/openLink';
import { Text } from './Text';

interface SourceCreditProps {
  credit: Credit;
  /** What is credited, for screen readers: "Photo of Amber Fort", "Summary". */
  subject: string;
}

// A one-line credit is 16dp tall; this brings its touch target to 48dp without spreading the layout.
const HIT_SLOP = { top: 16, bottom: 16, left: 0, right: 0 };

/** The author, licence and source of a photo or text, as its licence requires. Tap opens the source page. */
export function SourceCredit({ credit, subject }: SourceCreditProps) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${subject}: ${credit.attribution}. Opens the source page.`}
      hitSlop={HIT_SLOP}
      onPress={() => openLink(credit.source_url)}
    >
      <Text variant="bodySmall" color="onSurfaceVariant">
        {credit.attribution}
      </Text>
    </Pressable>
  );
}
