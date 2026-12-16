import type { ArtifactValue, Run, RunEvent } from '@circuits/contracts';

export interface RunRepository {
  unfinished(): Run[];
  get(id:string): Run;
  events(id:string, after:number): RunEvent[];
  transaction(fn:()=>void): void;
  insert(run:Run, snapshot:unknown): void;
  save(run:Run): void;
  event(id:string, type:string, nodeId:string|undefined, data:Record<string,unknown>): void;
  artifact(runId:string, nodeId:string, port:string, value:ArtifactValue): void;
  pins(workflowId:string): Record<string,string>;
  setPin(workflowId:string,nodeId:string,runId?:string): void;
}
