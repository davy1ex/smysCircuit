import test from 'node:test';
import assert from 'node:assert/strict';
import type { Run, RunEvent } from '@circuits/contracts';
import { applyExecutionEvent, deliveryForEdge, deliveryKey, executionView, recentDelivery } from '../../apps/web/src/shared/execution-view/index.ts';

const at='2026-12-16T12:00:00.000Z';
const run=(id='current'):Run=>({id,workflowId:'workflow',revision:1,status:'running',calls:0,startedAt:at,
  attempts:['source','a','b'].map(nodeId=>({nodeId,status:'queued',inputs:{}}))});
const event=(seq:number,type:string,nodeId?:string,data:Record<string,unknown>={}):RunEvent=>({seq,type,nodeId,data,at});

test('node activity is independent per run and node, and terminal events stop it',()=>{
  let view=executionView(run());
  view=applyExecutionEvent(view,'current',event(1,'node.started','a'));
  view=applyExecutionEvent(view,'current',event(2,'node.started','b'));
  assert.equal(view.nodes.a,'running');assert.equal(view.nodes.b,'running');
  const before=view;
  assert.equal(applyExecutionEvent(view,'previous',event(99,'node.terminal','a',{status:'failed'})),before);
  assert.equal(applyExecutionEvent(view,'current',event(1,'node.terminal','a',{status:'failed'})),before);
  view=applyExecutionEvent(view,'current',event(3,'node.terminal','a',{status:'succeeded'}));
  assert.equal(view.nodes.a,'succeeded');assert.equal(view.nodes.b,'running');
  view=applyExecutionEvent(view,'current',event(4,'node.started','a'));
  assert.equal(view.nodes.a,'succeeded');
  view=applyExecutionEvent(view,'current',event(5,'run.terminal',undefined,{status:'cancelled'}));
  assert.equal(view.nodes.b,'cancelled');assert.equal(view.nodes.source,'skipped');
  view=applyExecutionEvent(view,'current',event(6,'node.started','b'));
  assert.equal(view.nodes.b,'cancelled');
});

test('only resolved committed artifacts create finite delivery indications',()=>{
  let view=executionView(run());
  view=applyExecutionEvent(view,'current',event(1,'node.terminal','source',{status:'succeeded'}));
  view=applyExecutionEvent(view,'current',event(2,'response.delta','a',{text:'partial'}));
  view=applyExecutionEvent(view,'current',event(3,'artifact.committed','a',{outputs:{}}));
  assert.deepEqual(view.deliveries,{});
  view=applyExecutionEvent(view,'current',event(4,'inputs.resolved','b',{inputs:{input:[
    {type:'text',value:'partial'},
    {type:'text',value:'committed',id:'artifact',source:{nodeId:'a',port:'response',runId:'current'}}
  ]}}));
  const delivery=view.deliveries[deliveryKey('a','response','b','input')];
  assert.equal(delivery?.artifactId,'artifact');
  assert.equal(recentDelivery(delivery,Date.parse(at)+100),100);
  assert.equal(recentDelivery(delivery,Date.parse(at)+601),undefined);
  assert.equal(Object.keys(view.deliveries).length,1);
  const edge={id:'edge',source:'a',sourcePort:'response',target:'b',targetPort:'input',enabled:true,order:0};
  assert.equal(deliveryForEdge(view,'current',edge)?.artifactId,'artifact');
  assert.equal(deliveryForEdge(view,'current',{...edge,enabled:false}),undefined);
  assert.equal(deliveryForEdge(view,'previous',edge),undefined);
  const history=executionView({...run(),status:'succeeded'});
  assert.deepEqual(applyExecutionEvent(history,'current',event(1,'inputs.resolved','b',{inputs:{input:[{id:'old',source:{nodeId:'a',port:'response'}}]}})).deliveries,{});
});
