import { IconBulb } from '../src/components/icons';
import { render, screen } from '@testing-library/react-native';
import { Tag } from '../src/components/Tag';
import { rounded } from '../src/theme/tokens.generated';

describe('Tag', () => {
  test('says where something came from in words, not just an icon', async () => {
    await render(<Tag icon={IconBulb} label="AI suggestion" />);

    expect(screen.getByText('AI suggestion')).toBeOnTheScreen();
  });

  test('is a pill, in sentence case', async () => {
    await render(<Tag icon={IconBulb} label="AI suggestion" />);

    expect(screen.getByTestId('tag')).toHaveStyle({ borderRadius: rounded.pill });
    expect(screen.getByText('AI suggestion')).not.toHaveStyle({ textTransform: 'uppercase' });
  });

  test('reads as one item to a screen reader', async () => {
    await render(<Tag icon={IconBulb} label="AI suggestion" />);

    expect(screen.getByLabelText('AI suggestion')).toBeOnTheScreen();
  });
});
