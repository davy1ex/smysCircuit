import type {Run} from '@circuits/contracts';

export const isTerminalRun=(run?:Run)=>!!run && !['queued','running','waiting_for_human'].includes(run.status);
export const reconcileRun=(runs:Run[],run:Run)=>runs.some(r=>r.id===run.id)
  ? runs.map(r=>r.id===run.id ? run : r) : [run,...runs];
