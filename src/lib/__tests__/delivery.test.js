import { describe, expect, it } from 'vitest';
import { deliver, uniqueRecipients } from '../delivery';
import { readPages } from '../workspace';

describe('workspace data', () => {
  it('never counts missing, incomplete or timed out results as accepted', async () => {
    const batch = Array.from({ length: 51 }, (_, i) => ({ requestId: String(i) }));
    const logs = await deliver(batch, async (items) => {
      if (items.length === 1) throw new Error('timeout');
      return {
        data: {
          results: [
            { requestId: '0', status: 'accepted', messageId: 'ok' },
            { requestId: '1', status: 'failed' },
            { requestId: '2', status: 'accepted' },
          ],
        },
      };
    });
    expect(logs.filter((l) => l.status === 'accepted')).toHaveLength(1);
    expect(logs.filter((l) => l.status === 'unknown')).toHaveLength(48);
    expect(logs[50].status).toBe('skipped');
  });
  it('stops later batches on throttling or transport failure', async () => {
    for (const timeout of [true, false]) {
      let calls = 0;
      const logs = await deliver(Array.from({ length: 51 }, (_, requestId) => ({ requestId })), async () => {
        calls++;
        if (timeout) throw Error('timeout');
        return { data: { paused: true, results: [{ requestId: 0, status: 'failed' }] } };
      });
      expect(calls).toBe(1);
      expect(logs[0].status).toBe(timeout ? 'unknown' : 'failed');
      expect(logs[50].status).toBe('skipped');
    }
  });
  it('keeps one lead per nonempty address', () => {
    const first = { email: 'A@example.test' };
    expect(uniqueRecipients([first, { email: ' a@example.test ' }, { email: ' ' }])).toEqual([first]);
  });
  it('reads beyond a lower API row cap', async () => {
    const all = Array.from({ length: 1201 }, (_, i) => i);
    expect(await readPages((start) => ({ count: all.length, data: all.slice(start, start + 100) }))).toEqual(
      all,
    );
  });
});
