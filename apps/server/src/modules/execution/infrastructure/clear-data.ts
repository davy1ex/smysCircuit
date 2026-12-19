import { createHash } from 'node:crypto';
import type { ExecutionDataPreview } from '@circuits/contracts';
import type { Store } from '../../../shared/store.ts';
import { SafeError } from '../../../shared/errors.ts';

export function previewExecutionData(store: Store, workflowId: string): ExecutionDataPreview {
  const runs = store.db.prepare('SELECT id,status FROM runs WHERE workflow_id=? AND id NOT IN (SELECT run_id FROM conversation_runs) ORDER BY id')
    .all(workflowId) as {id:string;status:string}[];
  const pins = store.db.prepare('SELECT node_id,run_id FROM pins WHERE workflow_id=? ORDER BY node_id')
    .all(workflowId) as {node_id:string;run_id:string}[];
  const count = (table: 'artifacts' | 'events' | 'interactions') =>
    (store.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE run_id IN (SELECT id FROM runs WHERE workflow_id=? AND id NOT IN (SELECT run_id FROM conversation_runs))`)
      .get(workflowId) as {n:number}).n;
  const token = createHash('sha256').update(JSON.stringify([workflowId, runs, pins])).digest('hex');
  return {
    runCount:runs.length, artifactCount:count('artifacts'), eventCount:count('events'),
    interactionCount:count('interactions'), pinCount:pins.length,
    active:runs.some(r=>['queued','running','waiting_for_human'].includes(r.status)), token
  };
}

export function clearExecutionData(store: Store, workflowId: string, token: string) {
  store.transaction(()=>{
    const preview = previewExecutionData(store, workflowId);
    if (preview.active) throw new SafeError('BUSY','Finish or cancel this workflow execution before clearing data',409);
    if (preview.token !== token) throw new SafeError('STALE','Execution data changed. Review the updated counts before clearing.',409);
    if (store.db.prepare('SELECT 1 FROM pins WHERE workflow_id<>? AND run_id IN (SELECT id FROM runs WHERE workflow_id=? AND id NOT IN (SELECT run_id FROM conversation_runs))')
      .get(workflowId,workflowId)) throw new SafeError('CONFLICT','Execution data is referenced by another workflow',409);
    store.db.prepare('DELETE FROM pins WHERE workflow_id=?').run(workflowId);
    for (const table of ['events','artifacts','interactions'] as const)
      store.db.prepare(`DELETE FROM ${table} WHERE run_id IN (SELECT id FROM runs WHERE workflow_id=? AND id NOT IN (SELECT run_id FROM conversation_runs))`).run(workflowId);
    store.db.prepare('DELETE FROM runs WHERE workflow_id=? AND id NOT IN (SELECT run_id FROM conversation_runs)').run(workflowId);
  });
}
