import { render, screen } from '@testing-library/react-native';
import { Text } from '../src/components/Text';
import { Ticket } from '../src/components/Ticket';
import { colors, rounded } from '../src/theme/tokens.generated';

const facts = [
  { label: 'Dates', text: '12–15 Mar' },
  { label: 'Days', text: '4' },
  { label: 'Travellers', text: '2' },
  { label: 'Budget', text: '', money: { amountMinor: 2500000, currency: 'INR' } },
];

describe('Ticket', () => {
  test('shows the title and the subline on the navy band', async () => {
    await render(<Ticket title="Jaipur: 4 days" subline="From Mumbai" facts={facts} />);

    expect(screen.getByText('Jaipur: 4 days')).toBeOnTheScreen();
    expect(screen.getByText('From Mumbai')).toBeOnTheScreen();
    expect(screen.getByTestId('ticket-band')).toHaveStyle({ backgroundColor: colors.light.headerBand });
  });

  test('every fare box has a label and a value, and money goes through MoneyText', async () => {
    await render(<Ticket title="Jaipur: 4 days" facts={facts} />);

    expect(screen.getByText('12–15 Mar')).toBeOnTheScreen();
    expect(screen.getByText('₹25,000')).toBeOnTheScreen();
    expect(screen.getAllByTestId('fare-box')).toHaveLength(4);
  });

  test('a screen reader hears each fare box as one phrase, with money in words', async () => {
    await render(<Ticket title="Jaipur: 4 days" facts={facts} />);

    expect(screen.getByLabelText('Dates: 12–15 Mar')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Budget: 25,000 Indian rupees/)).toBeOnTheScreen();
  });

  test('has the 10dp ticket radius and a perforation with two notches', async () => {
    await render(<Ticket title="Jaipur: 4 days" facts={facts}><Text>Stub</Text></Ticket>);

    expect(screen.getByTestId('ticket')).toHaveStyle({ borderRadius: rounded.ticket });
    expect(screen.getByTestId('perforation-notch-left')).toBeOnTheScreen();
    expect(screen.getByTestId('perforation-notch-right')).toBeOnTheScreen();
    expect(screen.getByText('Stub')).toBeOnTheScreen();
  });

  test('no perforation when there is no stub below it', async () => {
    await render(<Ticket title="Jaipur: 4 days" facts={facts} />);

    expect(screen.queryByTestId('perforation-notch-left')).toBeNull();
  });
});
