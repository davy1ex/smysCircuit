import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boundedResearchQuery,baseChatSnapshot,withChatKnowledge,upgradeChatResearch,isModelResearchChat,withoutModelResearch,supportsModelTools} from '@circuits/contracts';
import type {Workflow} from '@circuits/contracts';
import {createRegistry} from '@circuits/components';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';

const graph=(name:string)=>JSON.parse(readFileSync('examples/workflows/'+name+'.json','utf8')) as Workflow;
test('research copies preserve the original and validate both execution paths',()=>{
  const registry=createRegistry();
  for(const name of ['21-chat-reconstructed','32-chat-with-search']) {
    const original=graph(name),before=JSON.stringify(original),copy=upgradeChatResearch(original);
    assert.equal(JSON.stringify(original),before);
    assert.ok(isModelResearchChat(copy));
    validateGraph(copy,registry,true);validateGraph(withoutModelResearch(copy),registry,true);
    const sources=[{kind:'file' as const,fileId:'file',allowPrivate:false}];
    const snapshot=withChatKnowledge(copy,sources);
    assert.deepEqual(baseChatSnapshot(snapshot,sources),copy);
  }
  assert.ok(isModelResearchChat(graph('33-model-driven-research')));
  assert.equal(supportsModelTools('generic'),false);
  assert.equal(supportsModelTools('lm-studio'),true);
});
test('model queries respect configured search limits',()=>{
  const limits={domain:'reddit.com',after:'2024-01-01',before:'2026-12-20',limit:4};
  assert.deepEqual(boundedResearchQuery({query:'SMYS'},limits),{...limits,query:'SMYS'});
  assert.throws(()=>boundedResearchQuery({query:'SMYS',domain:'example.org'},limits));
  assert.throws(()=>boundedResearchQuery({query:'SMYS',after:'2020-01-01'},limits));
  assert.throws(()=>boundedResearchQuery({query:'SMYS',before:'2030-01-01'},limits));
});
test('a disconnected model step never receives search tools',async()=>{
  const step=createRegistry().get('core.research-step','1.0.0')!;
  let tools:unknown;
  const result=await step.execute({config:{modelMode:'inline',profileAlias:'test',systemMode:'inline',systemPrompt:''},
    inputs:{input:[{type:'text',value:'Find it online'}]},signal:new AbortController().signal,
    services:{async infer(req){tools=req.tools;return 'No connected search.';}}});
  assert.equal(tools,undefined);
  assert.equal(result.response?.value,'No connected search.');
});
