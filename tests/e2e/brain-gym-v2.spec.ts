import {test,expect} from '@playwright/test';
import type {APIRequestContext} from '@playwright/test';
import type {Run,RunEvent,WorkflowRecord} from '@circuits/contracts';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const r=await request.post('/api'+path,{headers:{origin},data});
  expect(r.ok(),await r.text()).toBeTruthy();return r.json();
}
async function wait(request:APIRequestContext,id:string,status:string,iteration?:number) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=await (await request.get('/api/runs/'+id)).json() as Run;
    if(iteration && !run.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration)) return '';
    return run.status;
  }).toBe(status);
  return run!;
}
async function latest(request:APIRequestContext,workflowId:string) {
  return (await (await request.get('/api/workflows/'+workflowId+'/runs')).json() as Run[])[0]!;
}

test('Brain Gym v2 runs genuine retries, exposes iteration history and records limit outcomes',async({page,request})=>{
  const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
  const wrong=JSON.stringify({correct:false,assessment:'incorrect',feedback:'Nine does not satisfy the equation.',hint:'Subtract 5 first.'});
  const right=JSON.stringify({correct:true,assessment:'correct',feedback:'Correct. Divide 15 by 3 to get 5.',hint:'Well done.'});
  const f=await fixture('json',[exercise,wrong,right,exercise,wrong,wrong,wrong,wrong,wrong,exercise,wrong,wrong,wrong,wrong,right]);
  try {
    const p=await post(request,'/providers',{alias:'brain-v2-browser',endpoint:f.endpoint,model:'fixture',stream:false}) as {id:string};
    const graph=await (await request.get('/api/examples/brain-gym-v2')).json();
    const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
    const binding=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId:p.id}});
    expect(binding.ok()).toBeTruthy();
    if(process.env.CAPTURE_C00310) await page.setViewportSize({width:1920,height:1080});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
    await expect(page.getByRole('tab',{name:graph.name,exact:true})).toHaveAttribute('aria-selected','true');
    const editor=page.locator('.document-editor.visible');
    await page.getByRole('button',{name:'Fit View'}).click();
    if(process.env.CAPTURE_C00310) {
      await editor.getByRole('button',{name:'Focus scope'}).click();
      await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    }
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=> (await latest(request,w.id))?.status).toBe('waiting_for_human');
    const first=await latest(request,w.id);
    await wait(request,first.id,'waiting_for_human',1);
    await expect(editor.getByRole('textbox',{name:'Your answer'})).toBeVisible();
    await editor.getByRole('textbox',{name:'Your answer'}).fill('9');
    await editor.getByRole('button',{name:'Submit answer'}).click();
    const second=await wait(request,first.id,'waiting_for_human',2);
    expect(second.calls).toBe(2);
    await expect(editor.getByRole('region',{name:'Human interaction'})).toContainText('Subtract 5 first.');
    await expect(editor.getByRole('region',{name:'Human interaction'})).toContainText('Attempt 2');
    if(process.env.CAPTURE_C00310) {
      await editor.getByRole('button',{name:'Focus scope'}).click();
      await page.waitForTimeout(500);
      mkdirSync('docs/images/c00310',{recursive:true});
      await page.screenshot({path:'docs/images/c00310/second-attempt.png'});
    }
    await editor.getByRole('textbox',{name:'Your answer'}).fill('5. Subtract 5 to get 3x = 15, then divide by 3.');
    await editor.getByRole('button',{name:'Submit answer'}).click();
    const done=await wait(request,first.id,'succeeded');
    expect(done.loops?.['training-loop']?.reason).toBe('condition');
    expect(done.calls).toBe(3);
    const evaluations=done.attempts.filter(a=>a.nodeId==='evaluate');
    expect(evaluations).toHaveLength(2);
    expect(evaluations.map(a=>(a.outputs?.result?.value as {correct:boolean}).correct)).toEqual([false,true]);
    const messages=f.requests.slice(1,3).map(r=>r.body.messages as {content:string}[]);
    expect(messages[0]!.at(-1)!.content).toContain('9');
    expect(messages[1]!.at(-1)!.content).toContain('5. Subtract 5');
    expect(messages[1]!.at(-1)!.content).toContain(exercise);
    await page.getByRole('button',{name:'Fit View'}).click();
    await editor.locator('.node-header strong').getByText('Answer Evaluator',{exact:true}).dblclick();
    const focus=page.getByRole('dialog',{name:/Answer Evaluator.*Node Focus/});
    await expect(focus).toBeVisible();
    const history=focus.getByLabel('Iteration history');
    await expect(history).toBeVisible();
    await history.selectOption({index:2});
    await expect(focus).toContainText('Nine does not satisfy');
    await history.selectOption({index:1});
    if(process.env.CAPTURE_C00310) await page.screenshot({path:'docs/images/c00310/iteration-history.png'});
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=> (await latest(request,w.id))?.id).not.toBe(first.id);
    const next=await latest(request,w.id);
    for(let i=1;i<=5;i++) {
      await wait(request,next.id,'waiting_for_human',i);
      await editor.getByRole('textbox',{name:'Your answer'}).fill('9');
      await editor.getByRole('button',{name:'Submit answer'}).click();
    }
    const exhausted=await wait(request,next.id,'succeeded');
    expect(exhausted.calls).toBe(6);
    expect(exhausted.loops?.['training-loop']?.reason).toBe('iteration_limit');
    expect(exhausted.attempts.find(a=>a.nodeId==='viewer')?.inputs.text?.[0]?.value).toContain('Training not passed');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=> (await latest(request,w.id))?.id).not.toBe(next.id);
    const last=await latest(request,w.id);
    for(let i=1;i<=5;i++) {
      await wait(request,last.id,'waiting_for_human',i);
      await editor.getByRole('textbox',{name:'Your answer'}).fill(i===5?'5. Subtract 5, then divide by 3.':'9');
      await editor.getByRole('button',{name:'Submit answer'}).click();
    }
    const fifth=await wait(request,last.id,'succeeded');
    expect(fifth.loops?.['training-loop']?.reason).toBe('condition');
    expect(fifth.loops?.['training-loop']?.iteration).toBe(5);
    expect(fifth.attempts.find(a=>a.nodeId==='viewer')?.inputs.text?.[0]?.value).toContain('Training passed');

    if(process.env.CAPTURE_C00310) {
      const readTrace=async(id:string)=>{
        const events=await (await request.get('/api/runs/'+id+'/events')).text();
        return events.split('\n').filter(l=>l.startsWith('data: ')).map(l=>JSON.parse(l.slice(6)) as RunEvent)
          .filter(e=>['node.started','human.requested','human.submitted','artifact.committed','loop.iteration','loop.terminal','run.terminal'].includes(e.type))
          .map(e=>({seq:e.seq,type:e.type,node:e.nodeId,iteration:e.data.iteration,reason:e.data.reason,status:e.data.status}));
      };
      const trace=await readTrace(done.id);
      writeFileSync('docs/images/c00310/evidence.json',JSON.stringify({source:'Production browser test with deterministic loopback provider',trace,
        requests:f.requests.map(r=>r.body),
        interactions:done.attempts.filter(a=>a.nodeId==='human').map(a=>({iteration:a.iteration,question:a.interaction?.request.value.value,action:a.interaction?.action})),
        evaluations:evaluations.map(a=>({iteration:a.iteration,result:a.outputs?.result?.value})),
        fifthAttempt:{calls:fifth.calls,reason:fifth.loops?.['training-loop']?.reason},
        successful:{calls:done.calls,reason:done.loops?.['training-loop']?.reason},
        exhausted:{calls:exhausted.calls,reason:exhausted.loops?.['training-loop']?.reason,
          trace:await readTrace(exhausted.id),
          evaluations:exhausted.attempts.filter(a=>a.nodeId==='evaluate').map(a=>({iteration:a.iteration,result:a.outputs?.result?.value})),
          outcome:exhausted.attempts.find(a=>a.nodeId==='viewer')?.inputs.text?.[0]?.value}},null,2)+'\n');
    }
  } finally {await f.close();}
});
