import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Run,RunPlan,Workflow,WorkflowRecord,Provider,Interaction} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
const russian='Решите 3x + 5 = 20. Объясните решение.';
const initial={task:exercise,expected:5,topic:'Linear equations',language:'English',difficulty:'standard'};
const intent=(overrides:Record<string,unknown>={})=>({
  hasAnswer:false,answer:'',assistance:'none',language:'',difficulty:'',topic:'',
  changeLanguage:false,changeDifficulty:false,changeTopic:false,
  advance:false,correctPrior:false,end:false,offTopic:false,...overrides
});
const evaluation=(overrides:Record<string,unknown>={})=>{
  const {newTask,correct,expected,difficulty,topic,...presentation}={
    task:exercise,feedback:'Continue.',expected:5,newTask:false,acceptLanguage:false,
    difficulty:'standard',topic:'Linear equations',correct:false,assessment:'other',...overrides
  };
  void correct;
  return {...presentation,...(newTask?{expected,newTask,difficulty,topic}:{})};
};
type Spec=NonNullable<Interaction['request']['specification']>;
function content(body:Record<string,unknown>) {
  const messages=body.messages as {role:string;content:string}[];
  return messages.at(-1)!.content;
}
function parts(body:Record<string,unknown>):unknown[] {
  return content(body).split('\n\n').map(s=>JSON.parse(s) as unknown);
}
async function harness(example:string,responses:unknown[],edit?:(g:Workflow)=>void) {
  const directory=mkdtempSync(join(tmpdir(),'adaptive-correction-'));
  const f=await fixture('json',responses.map(r=>typeof r==='string'?r:JSON.stringify(r)));
  let server=createApp({directory}),base='';
  async function listen() {
    await server.app.listen({host:'127.0.0.1',port:0});
    base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  }
  await listen();
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function close(){await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
  try {
    const p=await req<Provider>('/providers','POST',{alias:'correction-fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=await req<Workflow>('/examples/'+example);edit?.(graph);
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    async function start() {
      const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
      return req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    }
    const run=await start();
    async function wait(status:string,iteration?:number) {
      for(let n=0;n<600;n++) {
        const r=await req<Run>('/runs/'+run.id);
        if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
        if(['failed','limited','cancelled'].includes(r.status)) throw Error(JSON.stringify({status:r.status,error:r.error,termination:r.termination}));
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      throw Error('Timed out waiting for '+status);
    }
    async function pending(iteration:number) {
      const r=await wait('waiting_for_human',iteration);
      return r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    }
    async function choose(iteration:number,id:string,text='') {
      const i=await pending(iteration);
      await req('/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+i.id,'POST',
        {action:'choose',id,values:text?{text}:{}});
    }
    async function restart() {
      await server.app.close();server=createApp({directory});await listen();
    }
    return {f,run,w,req,wait,pending,choose,restart,close};
  } catch(e) {await close();throw e;}
}
function state(r:Run):Record<string,unknown> {
  return r.attempts.filter(a=>a.nodeId==='update' && a.status==='succeeded').at(-1)!.outputs!.result!.value as Record<string,unknown>;
}
function spec(i:Interaction):Spec {return i.request.specification!;}
function capture(name:string,run:Run,requests:{body:Record<string,unknown>}[]) {
  if(!process.env.CAPTURE_C003101_CORRECTION) return;
  const directory='docs/images/c003101';
  mkdirSync(directory,{recursive:true});
  writeFileSync(directory+'/'+name+'.json',JSON.stringify({
    source:'Deterministic loopback fixture; observed execution and provider requests',
    status:run.status,calls:run.calls,final:state(run),
    requests:requests.map(r=>({input:content(r.body)})),
    transitions:run.attempts.filter(a=>a.status==='succeeded' && ['human','classify','evaluate','replace','update'].includes(a.nodeId)).map(a=>({
      node:a.nodeId,iteration:a.iteration,output:a.outputs,
      ...(a.nodeId==='human'?{action:a.interaction?.action,specification:a.interaction?.request.specification}:{})
    }))
  },null,2)+'\n');
}

test('language, clarification and answers propagate through actual tutor state and requests',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,
    intent({changeLanguage:true,language:'Russian',assistance:'clarify'}),
    evaluation({task:russian,feedback:'Вычтите 5 из обеих частей.',acceptLanguage:true}),
    intent({assistance:'clarify'}),
    evaluation({task:russian,feedback:'Коэффициент 3 умножается на x.'}),
    intent({hasAnswer:true,answer:'x = 5',assistance:'hint'}),
    evaluation({task:russian,feedback:'Покажите шаги решения.',assessment:'incomplete'}),
    intent({hasAnswer:true,answer:'5. Вычитаем 5 и делим на 3.'}),
    evaluation({task:russian,feedback:'Верно.',correct:true,assessment:'correct'})
  ]);
  try {
    const first=await h.pending(1);
    assert.deepEqual(spec(first).actions.map(a=>a.id),['continue','end']);
    assert.equal(spec(first).task,exercise);assert.equal(spec(first).showCancel,false);
    await h.choose(1,'continue','пиши на русском и поясни вопрос');
    const secondInteraction=await h.pending(2),second=spec(secondInteraction);
    assert.equal(second.task,russian);assert.match(second.feedback!,/Вычтите/);
    assert.equal(second.state!.language,'Russian');assert.equal(second.state!.answers,0);assert.equal(second.state!.assistance,1);
    const [classificationState,submission]=parts(h.f.requests[1]!.body) as [Record<string,unknown>,{text:string}];
    assert.equal(classificationState.canonicalTask,exercise);assert.match(submission.text,/пиши на русском/);
    const [evalState,classified,raw]=parts(h.f.requests[2]!.body) as [Record<string,unknown>,ReturnType<typeof intent>,{text:string}];
    assert.equal(evalState.expected,5);assert.equal(classified.assistance,'clarify');assert.match(raw.text,/поясни/);
    await h.restart();
    assert.equal((await h.pending(2)).id,secondInteraction.id);assert.equal(h.f.requests.length,3);
    await h.choose(2,'continue','Что означает 3x?');
    const third=spec(await h.pending(3));
    assert.equal(third.task,russian);assert.match(third.feedback!,/Коэффициент/);
    const [nextState]=parts(h.f.requests[3]!.body) as [Record<string,unknown>];
    assert.equal(nextState.canonicalTask,exercise);assert.equal(nextState.task,russian);assert.equal(nextState.language,'Russian');
    await h.choose(3,'continue','x = 5, дай подсказку');
    const fourth=spec(await h.pending(4));
    assert.equal(fourth.state!.answers,1);assert.equal(fourth.state!.incorrect,0);assert.equal(fourth.state!.assistance,3);
    await h.choose(4,'continue','5. Вычитаем 5 и делим на 3.');
    const done=await h.wait('succeeded');
    const final=state(done);
    assert.equal(final.canonicalTask,exercise);assert.equal(final.expected,5);assert.equal(final.language,'Russian');
    assert.equal(final.answers,2);assert.equal(final.incorrect,0);assert.equal(final.assistance,3);assert.equal(final.reason,'learning completed');
    assert.equal(done.calls,9);assert.equal(h.f.requests.length,9);
    const checks=done.attempts.filter(a=>a.nodeId==='numeric' && a.status==='succeeded');
    assert.deepEqual(checks.map(a=>a.outputs!.matches!.value),[false,false,true,true]);
    capture('correction-tutor-trace',done,h.f.requests);
  } finally {await h.close();}
});

test('explicit actions retain supplementary language instructions and preserve the canonical task',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,intent({changeLanguage:true,language:'Russian',assistance:'clarify'}),
    evaluation({task:russian,feedback:'Разъяснение: 3 умножается на x.',acceptLanguage:true}),
    intent({changeLanguage:true,language:'English'}),evaluation({acceptLanguage:true})
  ],g=>{
    const n=g.nodes.find(n=>n.id==='spec')!;
    const s=JSON.parse(String(n.config.value)) as {actions:unknown[]};
    s.actions.splice(1,0,{id:'clarify',label:'Clarify question',requiredFields:[],presentation:'secondary',enabled:true});
    s.actions.splice(2,0,{id:'language',label:'Change language',requiredFields:['text'],presentation:'secondary',enabled:true});
    n.config.value=JSON.stringify(s);
  });
  try {
    await h.choose(1,'clarify','пиши на русском');
    const next=spec(await h.pending(2));
    assert.equal(next.task,russian);assert.match(next.feedback!,/Разъяснение/);
    assert.equal(next.state!.language,'Russian');assert.equal(next.state!.answers,0);assert.equal(next.state!.assistance,1);
    const [,submission]=parts(h.f.requests[1]!.body) as [unknown,{action:string;text:string}];
    assert.equal(submission.action,'clarify');assert.equal(submission.text,'пиши на русском');
    await h.choose(2,'language','English');
    const restored=spec(await h.pending(3));assert.equal(restored.task,exercise);assert.equal(restored.state!.language,'English');
    await h.choose(3,'end','Please review the explanation later.');
    const done=await h.wait('succeeded');
    assert.equal(state(done).canonicalTask,exercise);assert.equal(state(done).expected,5);
    assert.equal(state(done).endNote,'Please review the explanation later.');
    assert.equal(done.calls,5);
  } finally {await h.close();}
});

test('numeric mismatch and accepted task changes remain independent',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,intent({hasAnswer:true,answer:'9'}),evaluation({assessment:'incorrect',feedback:'Check the arithmetic.'}),
    intent({changeTopic:true,topic:'Fractions'}),evaluation({newTask:true,task:'Solve x/2 = 4.',expected:8,topic:'Fractions'}),
    intent({hasAnswer:true,answer:'7'}),evaluation({task:'Solve x/2 = 4.',expected:7,correct:true,assessment:'correct'})
  ]);
  try {
    await h.choose(1,'continue','9');await h.pending(2);
    await h.choose(2,'continue','Change to fractions');const next=spec(await h.pending(3));
    assert.equal(next.task,'Solve x/2 = 4.');assert.equal(next.state!.answers,1);assert.equal(next.state!.incorrect,1);
    await h.choose(3,'continue','7');const fourth=spec(await h.pending(4));
    assert.equal(fourth.state!.answers,2);assert.equal(fourth.state!.incorrect,2);
    await h.choose(4,'end');const done=await h.wait('succeeded');
    assert.equal(state(done).canonicalTask,'Solve x/2 = 4.');assert.equal(state(done).expected,8);
    assert.equal(done.calls,7);
  } finally {await h.close();}
});

test('a mixed answer and end request is processed before termination',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,intent({hasAnswer:true,answer:'5. Subtract 5 and divide by 3.',end:true}),
    evaluation({correct:true,assessment:'correct',feedback:'Correct. Session ended.'})
  ]);
  try {
    await h.choose(1,'continue','5. Subtract 5 and divide by 3. Then end the session.');
    const done=await h.wait('succeeded');
    assert.equal(state(done).answers,1);assert.equal(state(done).reason,'operator ended session');
    assert.equal(state(done).feedback,'Correct. Session ended.');assert.equal(done.calls,3);
  } finally {await h.close();}
});

test('off-topic input needs no numeric or Boolean assessment values',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,intent({offTopic:true,language:'English',difficulty:'standard',topic:'Linear equations'}),
    {task:exercise,feedback:'Please return to the equation when ready.',acceptLanguage:false,assessment:'other'}
  ]);
  try {
    await h.choose(1,'continue','я хочу какать');
    const next=spec(await h.pending(2));
    assert.equal(next.task,exercise);assert.equal(next.state!.answers,0);assert.equal(next.state!.incorrect,0);
    const messages=h.f.requests[2]!.body.messages as {role:string;content:string}[];
    const schema=JSON.parse(messages[0]!.content.split('\n').at(-1)!) as {properties:Record<string,unknown>};
    assert.equal(Object.hasOwn(schema.properties,'expected'),false);
    assert.equal(Object.hasOwn(schema.properties,'correct'),false);
    await h.choose(2,'end');await h.wait('succeeded');
  } finally {await h.close();}
});

test('a correct answer with a new topic does not finish the new task',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,intent({hasAnswer:true,answer:'5. Subtract 5 and divide by 3.',changeTopic:true,topic:'Fractions'}),
    evaluation({correct:true,assessment:'correct',newTask:true,task:'Solve x/2 = 4.',expected:8,topic:'Fractions'})
  ]);
  try {
    await h.choose(1,'continue','5. Subtract 5 and divide by 3. Next, fractions.');
    const next=spec(await h.pending(2));
    assert.equal(next.task,'Solve x/2 = 4.');assert.equal(next.state!.answers,1);
    await h.choose(2,'end');const done=await h.wait('succeeded');
    assert.equal(state(done).canonicalTask,'Solve x/2 = 4.');assert.equal(state(done).expected,8);
  } finally {await h.close();}
});

test('a declined topic change retains the original numeric criterion',async()=>{
  const h=await harness('brain-gym-v3',[
    initial,intent({changeTopic:true,topic:'An essay'}),
    {task:exercise,feedback:'This session uses numeric exercises.',expected:5,newTask:false,acceptLanguage:false,
      difficulty:'standard',topic:'Linear equations',assessment:'other'}
  ]);
  try {
    await h.choose(1,'continue','Change to an essay');
    const next=spec(await h.pending(2));assert.equal(next.task,exercise);
    await h.choose(2,'end');const done=await h.wait('succeeded');
    assert.equal(state(done).canonicalTask,exercise);assert.equal(state(done).expected,5);
  } finally {await h.close();}
});

test('a reduced model budget stops before classification without retry',async()=>{
  const h=await harness('brain-gym-v3',[initial],g=>{g.budget!.maxModelCalls=1;});
  try {
    await h.choose(1,'continue','Explain the question');
    const done=await h.wait('limited');
    assert.equal(done.termination,'budget_exhausted');assert.equal(done.calls,1);assert.equal(h.f.requests.length,1);
  } finally {await h.close();}
});

test('unrelated interview uses the same interpretation and presentation flow',async()=>{
  const ru='Что вы хотите достичь?';
  const h=await harness('adaptive-interview',[
    intent({changeLanguage:true,language:'Russian',assistance:'clarify'}),
    {task:ru,feedback:'Опишите желаемый результат.',acceptLanguage:true},
    intent({hasAnswer:true,answer:'Создать схему',advance:true}),
    {task:'Как вы поймёте, что достигли успеха?',feedback:'Ответ записан.',acceptLanguage:false},
    intent({correctPrior:true,answer:'Создать интервью'}),
    {task:'Как вы поймёте, что достигли успеха?',feedback:'Первый ответ исправлен.',acceptLanguage:false},
    intent({hasAnswer:true,answer:'Есть результат',advance:true}),
    {task:'Как вы поймёте, что достигли успеха?',feedback:'Спасибо.',acceptLanguage:false}
  ]);
  try {
    await h.choose(1,'continue','Пиши на русском и уточни вопрос');
    let next=spec(await h.pending(2));assert.equal(next.task,ru);assert.equal(next.state!.language,'Russian');
    await h.choose(2,'continue','Создать схему. Перейдём дальше.');
    next=spec(await h.pending(3));assert.match(next.task,/успеха/);
    assert.equal(next.progress!.current,2);
    const [session]=parts(h.f.requests[2]!.body) as [Record<string,unknown>];
    assert.equal(session.canonicalTask,'What are you trying to achieve?');assert.equal(session.language,'Russian');
    await h.choose(3,'continue','Исправь первый ответ на «Создать интервью»');await h.pending(4);
    await h.choose(4,'continue','Есть результат. Закончим.');
    const done=await h.wait('succeeded');const final=state(done);
    assert.equal(final.answerOne,'Создать интервью');assert.equal(final.answerTwo,'Есть результат');
    assert.equal(final.answers,2);assert.equal(final.assistance,1);assert.equal(final.reason,'interview completed');
    assert.equal(done.calls,8);
    capture('correction-interview-trace',done,h.f.requests);
  } finally {await h.close();}
});

test('invalid classification fails without retry and explicit end makes no call',async()=>{
  const h=await harness('brain-gym-v3',[initial,'{"hasAnswer":true}']);
  try {
    await h.choose(1,'continue','Maybe');
    const failed=await h.wait('failed');
    assert.match(failed.error??'',/Structured output validation/);assert.equal(failed.calls,2);assert.equal(h.f.requests.length,2);
  } finally {await h.close();}
  const end=await harness('brain-gym-v3',[initial]);
  try {
    await end.choose(1,'end');const done=await end.wait('succeeded');
    assert.equal(done.calls,1);assert.equal(state(done).answers,0);assert.equal(state(done).reason,'operator ended session');
  } finally {await end.close();}
});
