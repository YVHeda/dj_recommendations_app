import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION } from '../src/engine';

describe('engine scaffold', () => {
  it('exports a version string', () => {
    expect(typeof ENGINE_VERSION).toBe('string');
  });
});
