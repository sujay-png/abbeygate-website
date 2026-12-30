import { describe, expect, it } from 'vitest';
import { isBicolorProduct } from './color-helpers';
import { getBaseName, getNameColour } from './product-name';

describe('product names', () => {
  it.each([
    ['Apple Peel A5 Notebook, Feint Ruled, Black', 'Black'],
    ['Apple Peel A5 Notebook, Feint Ruled – Black', 'Black'],
    ['Richmond Diary, Day Per Page – Dark Blue', 'Dark Blue'],
    ['Pocket Diary, Week To View &#8211; Blue-Royal Blue', 'Blue-Royal Blue'],
    ['Leather Wallet', ''],
    [undefined, ''],
  ])('reads the colour of %s', (name, colour) => {
    expect(getNameColour(name)).toBe(colour);
  });

  it('gives both name styles the same base name', () => {
    expect(getBaseName('Leather Wallet, Black')).toBe('Leather Wallet');
    expect(getBaseName('Leather Wallet – Black')).toBe('Leather Wallet');
  });

  it('only treats a hyphenated colour as two-tone', () => {
    expect(isBicolorProduct('Pocket Diary, Week To View – Blue-Red')).toBe(true);
    expect(isBicolorProduct('Pocket Diary, Week To View – Blue')).toBe(false);
  });
});
