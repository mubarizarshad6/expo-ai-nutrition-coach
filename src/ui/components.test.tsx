import { fireEvent, render, screen } from '@testing-library/react-native';

import { todayMeals } from '@/data/demo';
import { useApp } from '@/data/store';

import { ItemRow } from './ItemRow';
import { MacroMeter, NutritionPanel, PlateBar } from './nutrition';
import { WaterRow } from './WaterRow';

const targets = { kcal: 1820, protein: 134, carbs: 184, fat: 61 };

describe('NutritionPanel', () => {
  it('shows calories, each macro as a share of the day, and its confidence', async () => {
    await render(<NutritionPanel totals={{ kcal: 1331, protein: 62, carbs: 102, fat: 75 }} targets={targets} confidence="medium" />);
    expect(screen.getByText('Nutrition estimate')).toBeTruthy();
    expect(screen.getByLabelText('1,331 calories')).toBeTruthy();
    expect(screen.getByText('46% of day')).toBeTruthy();
    expect(screen.getByText('123% of day')).toBeTruthy();
    expect(screen.getByLabelText('Medium confidence')).toBeTruthy();
  });

  it('can be titled as label facts for barcode products', async () => {
    await render(
      <NutritionPanel title="Nutrition facts" totals={{ kcal: 124, protein: 17, carbs: 7, fat: 3 }} targets={targets} confidence="high" />,
    );
    expect(screen.getByText('Nutrition facts')).toBeTruthy();
  });
});

describe('PlateBar and MacroMeter', () => {
  it('describes the day for screen readers', async () => {
    await render(<PlateBar meals={todayMeals('2026-12-09')} target={1820} />);
    expect(screen.getByLabelText('1,200 of 1,820 calories eaten')).toBeTruthy();
  });

  it('labels a macro with eaten and target grams', async () => {
    await render(<MacroMeter macro="protein" eaten={70.4} target={134} />);
    expect(screen.getByLabelText('Protein 70 of 134 grams')).toBeTruthy();
  });
});

describe('ItemRow', () => {
  const fries = {
    id: 'f',
    name: 'French fries',
    portion: 'medium side',
    grams: 150,
    macros: { kcal: 466, protein: 5, carbs: 62, fat: 22 },
    confidence: 'medium' as const,
  };

  it('steps the portion and rescales calories', async () => {
    const onChange = jest.fn();
    await render(<ItemRow item={fries} onChange={onChange} onRemove={jest.fn()} />);
    expect(screen.getByText(/Check portion/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('More French fries'));
    expect(onChange.mock.calls[0][0]).toMatchObject({ grams: 160, macros: { kcal: 497 } });
  });

  it('removes the item when stepped to nothing', async () => {
    const onRemove = jest.fn();
    await render(
      <ItemRow item={{ ...fries, grams: 1, macros: { kcal: 3, protein: 0, carbs: 0, fat: 0 } }} onChange={jest.fn()} onRemove={onRemove} />,
    );
    await fireEvent.press(screen.getByLabelText('Less French fries'));
    expect(onRemove).toHaveBeenCalled();
  });
});

describe('WaterRow', () => {
  it('fills up to the tapped glass, and tapping the last full glass empties it', async () => {
    const onChange = jest.fn();
    await render(<WaterRow glasses={5} target={10} onChange={onChange} />);
    await fireEvent.press(screen.getByLabelText('Set water to 8 glasses'));
    await fireEvent.press(screen.getByLabelText('Set water to 5 glasses'));
    expect(onChange.mock.calls).toEqual([[8], [4]]);
  });
});

it('store: deleting a meal queues a tombstone for sync', () => {
  useApp.getState().loadDemo();
  const meal = useApp.getState().meals.at(-1)!;
  useApp.getState().deleteMeal(meal.id);
  expect(useApp.getState().meals.find((m) => m.id === meal.id)).toBeUndefined();
  expect(useApp.getState().outbox.at(-1)).toMatchObject({ table: 'meals', op: 'delete', key: meal.id });
});
