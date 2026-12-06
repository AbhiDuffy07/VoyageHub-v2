import { render, screen, userEvent } from '@testing-library/react-native';
import { BudgetCard } from '../src/features/trips/BudgetCard';
import * as tripBudget from '../src/features/trips/tripBudget';
import type { DayCostSide, PlanDay } from '../src/services/backendTypes';

const side = (low: number, high: number, currency = 'INR', complete = true): DayCostSide => ({ currency, low_minor: low, high_minor: high, complete });

const day = (n: number, resident: DayCostSide | null, foreigner: DayCostSide | null): PlanDay => ({
  day: n,
  title: `Day ${n}`,
  title_from_ai: false,
  free_day: false,
  minutes: 0,
  blocks: [],
  cost: resident || foreigner ? { label: 'estimate', resident, foreigner } : null,
});

// countryIso 'ZZ' never matches the test device's region, so visitor prices are the default.
const DISCLAIMER = 'Costs are approximate catalogue estimates. Check on the official site.';
const renderCard = (days: PlanDay[], budgetMinor = 6000000, currency = 'INR', countryIso: string | null = 'ZZ') =>
  render(<BudgetCard days={days} travellers={2} budgetMinor={budgetMinor} budgetCurrency={currency} countryIso={countryIso} disclaimer={DISCLAIMER} />);

describe('BudgetCard', () => {
  test('within budget: estimate for all travellers, "of" the budget, what is left and what it covers', async () => {
    await renderCard([day(1, side(100000, 100000), side(1000000, 1000000))]);

    expect(screen.getByText('Visitor prices')).toBeOnTheScreen();
    expect(screen.getByText('₹20,000')).toBeOnTheScreen(); // ₹10,000 per person × 2
    expect(screen.getByText('₹60,000')).toBeOnTheScreen();
    expect(screen.getByText('₹40,000')).toBeOnTheScreen();
    expect(screen.getByText(/2 people, 1 day · entry tickets and meals only/)).toBeOnTheScreen();
  });

  test('tapping the prices label switches to local prices (not saved)', async () => {
    await renderCard([day(1, side(100000, 100000), side(1000000, 1000000))]);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Visitor prices. Switch to local prices' }));

    expect(screen.getByText('Local prices')).toBeOnTheScreen();
    expect(screen.getByText('₹2,000')).toBeOnTheScreen();
  });

  test('over budget says so in words with an icon, not by colour alone', async () => {
    await renderCard([day(1, null, side(4000000, 4000000))]);

    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText(/Over budget by/)).toBeOnTheScreen();
    expect(screen.getByText('₹20,000')).toBeOnTheScreen(); // ₹80,000 − ₹60,000
  });

  test('over budget with a range counts from the low end, the amount that is sure', async () => {
    await renderCard([day(1, null, side(4000000, 5000000))]); // ₹80,000–₹1,00,000 for 2

    expect(screen.getByText(/Over budget by/)).toBeOnTheScreen();
    expect(screen.getByText('₹20,000')).toBeOnTheScreen(); // not ₹40,000 from the high end
  });

  test('owner emulator case: "From ₹8,880 of ₹12,000" fills the bar to 74%, no red, no over claim', async () => {
    // Was: full red bar and "May go over budget by up to ₹7,400" (from the ₹19,400 high end, not the shown ₹8,880).
    await renderCard([day(1, null, side(444000, 970000)), day(2, null, null)], 1200000);

    expect(screen.getByText('From')).toBeOnTheScreen();
    expect(screen.getByText('₹8,880')).toBeOnTheScreen();
    expect(screen.getByText('Some prices missing; estimate may be higher.')).toBeOnTheScreen();
    expect(screen.getByTestId('budget-bar-fill')).toHaveStyle({ width: '74%' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/left/)).toBeNull();
  });

  test('prices missing but the known ones already over: "at least", from the shown figure', async () => {
    await renderCard([day(1, null, side(4000000, 5000000)), day(2, null, null)]);

    expect(screen.getByText(/Over budget by at least/)).toBeOnTheScreen();
    expect(screen.getByText('₹20,000')).toBeOnTheScreen();
    expect(screen.getByText('Some prices missing; estimate may be higher.')).toBeOnTheScreen();
  });

  test('the disclaimer is shown once, in the card', async () => {
    await renderCard([day(1, null, side(100000, 100000))]);

    expect(screen.getAllByText(/Costs are approximate catalogue estimates/)).toHaveLength(1);
  });

  test('the country arriving after the first render still picks local prices (the default is not stuck)', async () => {
    const region = jest.spyOn(tripBudget, 'deviceRegion').mockReturnValue('IN');
    const days = [day(1, side(100000, 100000), side(1000000, 1000000))];
    const view = await renderCard(days, 6000000, 'INR', null); // the city file is still loading
    expect(screen.getByText('Visitor prices')).toBeOnTheScreen();

    await view.rerender(<BudgetCard days={days} travellers={2} budgetMinor={6000000} budgetCurrency="INR" countryIso="IN" disclaimer={DISCLAIMER} />);
    expect(screen.getByText('Local prices')).toBeOnTheScreen();
    region.mockRestore();
  });

  test('different currencies show both amounts and are not compared', async () => {
    await renderCard([day(1, side(1, 1), side(500000, 500000))], 100000, 'EUR');

    expect(screen.getByText('₹10,000')).toBeOnTheScreen();
    expect(screen.getByText("Different currencies, can't compare.")).toBeOnTheScreen();
    expect(screen.queryByTestId('budget-bar')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('no estimate at all says so and still shows the budget', async () => {
    await renderCard([day(1, null, null)]);

    expect(screen.getByText('No price estimate for this plan yet.')).toBeOnTheScreen();
    expect(screen.getByText('₹60,000')).toBeOnTheScreen();
  });
});
