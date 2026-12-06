import { Page, type PageLeaveContext, type GuardResult } from 'yvee';

class DraftPage extends Page<{ draft: string }> {
  override pageWillLeave(context: PageLeaveContext<{ draft: string }>): GuardResult {
    const draft: string = context.data.draft;
    const destination: string = context.to.path;
    const signal: AbortSignal = context.signal;
    // @ts-expect-error Route parameter snapshots are read-only.
    context.params.id = 'changed';
    void destination; void signal;
    return draft ? { kind: 'stop' } : { kind: 'allow' };
  }
}
void DraftPage;
