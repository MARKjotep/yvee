import { describe, expect, test } from 'bun:test';
import { mountSessionReconciliation } from '../../examples/session-reconciliation';

describe('session reconciliation without a browser', () => {
  test('does not subscribe or check, including null identity and disabled setup', () => {
    let calls = 0;
    const store = { snapshot: () => ({ identity: null, revision: 0 }), subscribe: () => { calls++; return () => {}; }, clear: () => { calls++; } };
    const check = async () => { calls++; return 'invalid' as const; };
    mountSessionReconciliation({ enabled: true, key: 'test', store, check })();
    mountSessionReconciliation({ enabled: false, key: 'test', store, check })();
    expect(calls).toBe(0);
  });
});
