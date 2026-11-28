import { render, screen, userEvent } from '@testing-library/react-native';
import { Stepper } from '../src/components/Stepper';

async function setup(value: number, min = 1, max = 14) {
  const onChange = jest.fn();
  await render(<Stepper label="Days" value={value} min={min} max={max} onChange={onChange} />);
  return { onChange };
}

describe('Stepper', () => {
  test('shows the label and the value', async () => {
    await setup(3);

    expect(screen.getByText('Days')).toBeOnTheScreen();
    expect(screen.getByText('3')).toBeOnTheScreen();
  });

  test('plus and minus change the value by one', async () => {
    const { onChange } = await setup(3);
    const user = userEvent.setup();

    await user.press(screen.getByRole('button', { name: 'More days' }));
    await user.press(screen.getByRole('button', { name: 'Fewer days' }));

    expect(onChange).toHaveBeenNthCalledWith(1, 4);
    expect(onChange).toHaveBeenNthCalledWith(2, 2);
  });

  test('cannot go below the minimum', async () => {
    const { onChange } = await setup(1);

    expect(screen.getByRole('button', { name: 'Fewer days' })).toBeDisabled();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Fewer days' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('cannot go above the maximum', async () => {
    const { onChange } = await setup(14);

    expect(screen.getByRole('button', { name: 'More days' })).toBeDisabled();
    await userEvent.setup().press(screen.getByRole('button', { name: 'More days' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('announces its value to a screen reader as a whole', async () => {
    await setup(3);

    expect(screen.getByRole('adjustable', { name: 'Days' })).toHaveAccessibilityValue({ now: 3, min: 1, max: 14 });
  });
});
