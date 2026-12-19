import type { ArtifactValue, Run, RunEvent, Interaction } from '@circuits/contracts';

export interface RunRepository {
  unfinished(): Run[];
  belongsToConversation(runId:string,conversationId:string):boolean;
  snapshot(id:string):unknown;
  suspend(interaction:Interaction, continuation:unknown):void;
  interaction(id:string):{interaction:Interaction; state:string; continuation:unknown};
  resolve(interaction:Interaction, state:string):void;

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
