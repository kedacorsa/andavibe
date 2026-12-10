import { describe, expect, it } from 'vitest';
import { imageSrcSet, imageUrl } from './images';

describe('imageUrl', () => {
  it('asks Cloudinary for a limited width in automatic format and quality', () => {
    expect(imageUrl('samples/food/spices', 640, 'demo')).toBe(
      'https://res.cloudinary.com/demo/image/upload/c_limit,w_640,f_auto,q_auto/samples/food/spices',
    );
  });

  it('encodes each part of the public id', () => {
    expect(imageUrl('a b/c?d', 320, 'demo')).toContain('/a%20b/c%3Fd');
  });

  it('gives null without a cloud name', () => {
    expect(imageUrl('x', 320, '')).toBeNull();
    expect(imageSrcSet('x', 640, '')).toBeNull();
  });
});

describe('imageSrcSet', () => {
  it('offers only the widths the slot can use', () => {
    const set = imageSrcSet('p', 640, 'demo') ?? '';
    expect(set.split(', ').map((entry) => entry.split(' ')[1])).toEqual(['320w', '480w', '640w']);
  });
});
