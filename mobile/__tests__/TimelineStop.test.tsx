import { render, screen } from '@testing-library/react-native';
import { Text } from '../src/components/Text';
import { TimelineStop } from '../src/components/TimelineStop';
import { colors } from '../src/theme/tokens.generated';

describe('TimelineStop', () => {
  test('shows its number inside a ring in the day colour, with a dark number on a card fill', async () => {
    await render(
      <TimelineStop number={3} day={2}>
        <Text>Amber Fort</Text>
      </TimelineStop>,
    );

    const ring = screen.getByTestId('stop-ring');
    expect(ring).toHaveStyle({ borderColor: colors.light.dayLine2, borderWidth: 4, backgroundColor: colors.light.surfaceContainerLowest });
    expect(screen.getByText('3')).toHaveStyle({ color: colors.light.onSurface });
    expect(screen.getByText('Amber Fort')).toBeOnTheScreen();
  });

  test('the rail is 4dp in the day colour; day 9 wraps to colour 2', async () => {
    await render(
      <TimelineStop number={1} day={9}>
        <Text>x</Text>
      </TimelineStop>,
    );

    expect(screen.getByTestId('stop-rail')).toHaveStyle({ width: 4, backgroundColor: colors.light.dayLine2 });
  });

  test('a stop with no known location shows an icon instead of a number', async () => {
    await render(
      <TimelineStop number={null} day={1}>
        <Text>Somewhere</Text>
      </TimelineStop>,
    );

    expect(screen.queryByText('1')).toBeNull();
    expect(screen.getByLabelText('No location yet')).toBeOnTheScreen();
  });

  test('the last stop ends the rail', async () => {
    await render(
      <TimelineStop number={2} day={1} last>
        <Text>End</Text>
      </TimelineStop>,
    );

    expect(screen.queryByTestId('stop-rail')).toBeNull();
  });
});
