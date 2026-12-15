import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from './cache';
import { createRemember } from './remember';

describe('remember', () => {
  it('loads once for a burst of identical requests', async () => {
    const remember = createRemember(memoryCache());
    const load = vi.fn(async () => {
      await new Promise((done) => setTimeout(done, 10));
      return 42;
    });
    const results = await Promise.all(Array.from({ length: 20 }, () => remember('k', 60, load)));
    expect(results.every((value) => value === 42)).toBe(true);
    expect(load).toHaveBeenCalledOnce();
  });
  it('keeps the answer, including null', async () => {
    const remember = createRemember(memoryCache());
    const load = vi.fn(async () => null);
    await remember('k', 60, load);
    await remember('k', 60, load);
    expect(load).toHaveBeenCalledOnce();
  });
  it('does not keep a failure', async () => {
    const remember = createRemember(memoryCache());
    await expect(remember('k', 60, () => Promise.reject(new Error('down')))).rejects.toThrow();
    await expect(remember('k', 60, async () => 7)).resolves.toBe(7);
  });
});
