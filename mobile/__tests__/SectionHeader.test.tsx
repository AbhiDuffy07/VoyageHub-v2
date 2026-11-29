import { render, screen, userEvent } from '@testing-library/react-native';
import { SectionHeader } from '../src/components/SectionHeader';

// The hook's own module, so the component sees the font scale each test sets (RN's Jest setup reports 2).
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 412, height: 915, scale: 2.625, fontScale: mockFontScale }),
}));

function withFontScale(fontScale: number) {
  mockFontScale = fontScale;
}

describe('SectionHeader', () => {
  test('shows the title as a header and a "See all" button that works', async () => {
    withFontScale(1);
    const onSeeAll = jest.fn();
    await render(<SectionHeader title="Beaches & islands" onSeeAll={onSeeAll} />);

    expect(screen.getByRole('header', { name: 'Beaches & islands' })).toBeOnTheScreen();
    expect(screen.getByText('See all')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'See all: Beaches & islands' }));
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  test('with large text, "See all" shrinks to its chevron so the title keeps the width', async () => {
    withFontScale(2);
    await render(<SectionHeader title="Temples & sacred sites" onSeeAll={jest.fn()} />);

    expect(screen.queryByText('See all')).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'See all: Temples & sacred sites' })).toBeOnTheScreen();
  });

  test('a long title wraps to at most two lines and may shrink a little, never past readable', async () => {
    withFontScale(2);
    await render(<SectionHeader title="Adventure & water sports" />);

    const title = screen.getByRole('header');
    expect(title.props.numberOfLines).toBe(2);
    expect(title.props.adjustsFontSizeToFit).toBe(true);
    expect(title.props.minimumFontScale).toBeGreaterThanOrEqual(0.75);
  });
});
