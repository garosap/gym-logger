import { describe, expect, it, vi } from 'vitest';
import { decide, findOrCreate, pull, push, FILE } from './gist';
import { emptyData } from './model';

describe('decide', () => {
  it('pushes when there is no remote copy yet', () => expect(decide(5, null, false)).toBe('push'));
  it('does nothing for an empty phone and no remote', () => expect(decide(0, null, false)).toBe('none'));
  it('pulls a newer remote', () => expect(decide(5, 9, false)).toBe('pull'));
  it('pushes a newer local', () => expect(decide(9, 5, false)).toBe('push'));
  it('pushes unsynced changes even with equal stamps', () => expect(decide(5, 5, true)).toBe('push'));
  it('does nothing when in step', () => expect(decide(5, 5, false)).toBe('none'));
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('gist client', () => {
  it('finds an existing backup gist', async () => {
    const f = vi.fn().mockResolvedValueOnce(json([{ id: 'a', files: { 'x.txt': {} } }, { id: 'b', files: { [FILE]: {} } }]));
    expect(await findOrCreate('t', emptyData(), f)).toBe('b');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('creates a secret gist when none exists', async () => {
    const f = vi.fn().mockResolvedValueOnce(json([])).mockResolvedValueOnce(json({ id: 'new' }, 201));
    expect(await findOrCreate('t', emptyData(), f)).toBe('new');
    const body = JSON.parse(f.mock.calls[1][1].body);
    expect(body.public).toBe(false);
    expect(Object.keys(body.files)).toEqual([FILE]);
  });

  it('reads truncated files from raw_url', async () => {
    const d = { ...emptyData(), updatedAt: 42 };
    const f = vi.fn()
      .mockResolvedValueOnce(json({ files: { [FILE]: { content: '{', truncated: true, raw_url: 'https://raw/x' } } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(d)));
    expect((await pull('t', 'g', f))?.updatedAt).toBe(42);
    expect(f.mock.calls[1][0]).toBe('https://raw/x');
  });

  it('explains a bad token', async () => {
    const f = vi.fn().mockResolvedValueOnce(json({}, 401));
    await expect(push('t', 'g', emptyData(), f)).rejects.toThrow(/rejected the token/);
  });
});
