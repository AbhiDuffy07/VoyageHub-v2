import { elevation } from '../src/theme/elevation';

describe('elevation', () => {
  test('light level 1 is a soft, low shadow', () => {
    const style = elevation('light', 1);

    expect(style.elevation).toBeGreaterThan(0);
    expect(style.shadowOpacity).toBeGreaterThan(0);
  });

  test('light level 2 sits higher than level 1', () => {
    expect(elevation('light', 2).elevation).toBeGreaterThan(elevation('light', 1).elevation);
    expect(elevation('light', 2).shadowRadius).toBeGreaterThan(elevation('light', 1).shadowRadius);
  });

  test('dark level 1 has no shadow (depth comes from the tone)', () => {
    expect(elevation('dark', 1)).toMatchObject({ elevation: 0, shadowOpacity: 0 });
  });

  test('dark level 2 keeps a shadow', () => {
    expect(elevation('dark', 2).elevation).toBeGreaterThan(0);
    expect(elevation('dark', 2).shadowOpacity).toBeGreaterThan(0);
  });
});
