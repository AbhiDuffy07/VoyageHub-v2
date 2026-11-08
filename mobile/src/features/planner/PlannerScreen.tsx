import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';

// Placeholder for S15 Planner. The stack header shows the title, so no top inset here.
export function PlannerScreen() {
  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-planner">
      <Text color="onSurfaceVariant">
        Pick a destination, dates, travellers, budget and interests here to get a day-by-day plan.
      </Text>
    </Screen>
  );
}
