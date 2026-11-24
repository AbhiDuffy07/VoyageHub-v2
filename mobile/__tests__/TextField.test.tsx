import { fireEvent, render, screen } from '@testing-library/react-native';
import { TextField } from '../src/components/TextField';
import { colors } from '../src/theme/tokens.generated';

describe('TextField', () => {
  test('is found by its label and reports typed text', async () => {
    const onChangeText = jest.fn();
    await render(<TextField label="Email address" value="" onChangeText={onChangeText} />);

    fireEvent.changeText(screen.getByLabelText('Email address'), 'a@b.co');

    expect(onChangeText).toHaveBeenCalledWith('a@b.co');
  });

  test('shows the visible label above the field', async () => {
    await render(<TextField label="Email address" value="" onChangeText={jest.fn()} />);

    expect(screen.getByText('Email address')).toBeOnTheScreen();
  });

  test('has no error message by default', async () => {
    await render(<TextField label="Email address" value="" onChangeText={jest.fn()} />);

    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  });

  test('shows an error as an alert, in the error colour', async () => {
    await render(<TextField label="Email address" value="x" onChangeText={jest.fn()} error="Enter a valid email address." />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Enter a valid email address.');
    expect(screen.getByText('Enter a valid email address.')).toHaveStyle({ color: colors.light.error });
  });

  test('is a 48dp pill on the stone fill', async () => {
    await render(<TextField label="Email address" value="" onChangeText={jest.fn()} />);

    expect(screen.getByLabelText('Email address')).toHaveStyle({
      minHeight: 48,
      borderRadius: 999,
      backgroundColor: colors.light.surfaceContainerHigh,
    });
  });
});
