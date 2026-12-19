import {z} from 'zod';
import {BOOLEAN,STRUCTURED,conversationStateSchema,participantIdSchema,messagesSchema,serializeConversationEvent} from '@circuits/contracts';
import type {ConversationState,ExplicitMessage} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {Manifest} from '@circuits/contracts';
import type {ComponentContext,ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

const port=(id:string,type:string,required=true,description=id)=>({id,type,required,description});
const base={version:'1.0.0',category:'Conversation',behavior:'pure',capabilities:[]} satisfies Partial<Manifest>;
const state=(ctx:ComponentContext):ConversationState=>{
  const v=ctx.inputs.state?.[0];
  if(v?.type!==STRUCTURED) throw new ComponentError('Expected conversation state');
  const result=conversationStateSchema.safeParse(v.value);
  if(!result.success) throw new ComponentError('Invalid conversation state');
  return result.data;
};
const ids=(s:unknown)=>String(s).split(',').map(x=>x.trim()).filter(Boolean);
const validId=participantIdSchema;
const configId=z.string().refine(v=>validId.safeParse(v).success);
const recipients=z.string().max(1500);
function validateRecipients(s:ConversationState,sender:string,rs:string[]) {
  if(!s.participants.some(p=>p.id===sender) || new Set(rs).size!==rs.length ||
    rs.some(r=>r===sender || !s.participants.some(p=>p.id===r))) throw new ComponentError('Unknown or duplicate recipient');
}
export const conversationAppend:ComponentDefinition={
  manifest:{...base,typeId:'core.conversation-append',label:'Conversation Append',
    description:'Commits one explicitly addressed message or a human session action to immutable conversation state.',
    documentation:componentDoc(['conversation','history','routing','delivery'],['Connect state and a response or adaptive interaction result.'],['Recipient IDs are validated against the state. Duplicate source artifacts are ignored.']),
    inputs:[port('state',STRUCTURED),port('message','text',false,'Completed participant response.'),port('action',STRUCTURED,false,'Adaptive interaction result.')],
    outputs:[port('state',STRUCTURED),port('ended',BOOLEAN)],defaults:{sender:'human',recipients:'',mode:'message'},
    fields:[{key:'sender',label:'Sender ID',kind:'text'},{key:'recipients',label:'Recipient IDs (comma separated)',kind:'text'},
      {key:'mode',label:'Message source',kind:'mode',options:['message','action']}],configSchema:{type:'object',additionalProperties:false}},
  config:z.object({sender:configId,recipients,mode:z.enum(['message','action'])}).strict(),
  async execute(ctx) {
    const s=state(ctx), sender=String(ctx.config.sender);
    const v=ctx.inputs[ctx.config.mode==='action'?'action':'message']?.[0];
    if(!v?.id) throw new ComponentError('A committed message or action is required');
    let content:string, rs=ids(ctx.config.recipients);
    if(ctx.config.mode==='action') {
      if(v.type!==STRUCTURED || !v.value || typeof v.value!=='object') throw new ComponentError('Invalid interaction result');
      const a=v.value as {action?:string;values?:Record<string,string>};
      if(a.action==='end') return {state:{type:STRUCTURED,value:{...s,ended:true}},ended:{type:BOOLEAN,value:true}};
      if(a.action!=='send') throw new ComponentError('Unknown conversation action');
      content=String(a.values?.text ?? '');
      try {rs=z.array(z.string()).max(20).parse(JSON.parse(a.values?.recipients ?? '[]'));} catch {throw new ComponentError('Invalid recipient selection');}
    } else {
      if(v.type!=='text' || typeof v.value!=='string') throw new ComponentError('Invalid message');
      content=v.value;
    }
    if(s.ended) throw new ComponentError('Conversation has ended');
    if(!rs.length) throw new ComponentError('Select at least one recipient');
    validateRecipients(s,sender,rs);
    if(!content.trim() || content.length>200000) throw new ComponentError('Empty or oversized message');
    if(!s.events.some(e=>e.source.artifactId===v.id)) {
      const sequence=s.events.length+1;
      const previousTurn=Math.max(0,...s.events.map(e=>e.turn));
      const human=s.participants.find(p=>p.id===sender)?.kind==='human';
      const turn=Math.max(ctx.iteration ?? 1,previousTurn+(human?1:0));
      s.events.push({id:'event-'+v.id,sequence,turn,sender,recipients:rs,content,
        source:{artifactId:v.id,nodeId:v.source?.nodeId ?? ctx.nodeId ?? 'unknown',invocationId:v.source?.attemptId}});
    }
    const value=conversationStateSchema.parse(s);
    return {state:{type:STRUCTURED,value},ended:{type:BOOLEAN,value:false}};
  }
};
export const conversationProject:ComponentDefinition={
  manifest:{...base,typeId:'core.conversation-project',label:'Conversation Projection',
    description:'Selects the explicitly delivered history for one participant and activates only when a new message is available.',
    documentation:componentDoc(['conversation','history','projection','routing'],['Connect active to inference input and memory to its memory port.'],['Other participants are serialized as attributed user data. No history is truncated.']),
    inputs:[port('state',STRUCTURED)],outputs:[port('active',STRUCTURED,false),port('skip',STRUCTURED,false),port('input','text',false),port('memory','messages',false)],
    defaults:{participant:'engineer',includeHistory:true},fields:[{key:'participant',label:'Participant ID',kind:'text'},
      {key:'includeHistory',label:'Include previous messages',kind:'boolean'}],configSchema:{type:'object'}},
  config:z.object({participant:configId,includeHistory:z.boolean()}).strict(),
  async execute(ctx):Promise<Record<string,import('@circuits/contracts').ArtifactValue>> {
    const s=state(ctx), id=String(ctx.config.participant);
    if(!s.participants.some(p=>p.id===id)) throw new ComponentError('Unknown participant');
    const visible=s.events.filter(e=>e.sender===id || e.recipients.includes(id));
    const last=visible.at(-1);
    if(s.ended || !last || last.sender===id) return {skip:{type:STRUCTURED,value:s}};
    const serialize=(e:typeof last)=>serializeConversationEvent(s,e);
    const memory:ExplicitMessage[]=ctx.config.includeHistory ? visible.slice(0,-1).filter(e=>!e.contextExcluded).map(e=>({
      role:e.sender===id?'assistant':'user',content:e.sender===id?e.content:serialize(e)
    })) : [];
    messagesSchema.parse(memory);
    return {active:{type:STRUCTURED,value:s},input:{type:'text',value:serialize(last),metadata:{sensitivity:'normal',derivedFrom:[],projection:{visible:visible.length}}},memory:{type:'messages',value:memory}};
  }
};
export const conversationViewer:ComponentDefinition={
  manifest:{...base,typeId:'core.conversation-viewer',label:'Conversation Viewer',category:'Outputs',renderer:'conversation',operator:[{id:'conversation',kind:'conversation',port:'state',defaultExposure:true}],
    description:'Displays the committed conversation state without invoking a provider.',
    documentation:componentDoc(['conversation','viewer','messages','output'],['Connect conversation state to view attributed messages.'],['Displays recorded state only. Live responses are marked uncommitted.']),
    inputs:[port('state',STRUCTURED)],outputs:[port('state',STRUCTURED)],defaults:{layout:'timeline'},fields:[{key:'layout',label:'Presentation',kind:'mode',options:['timeline','participants'],help:'Choose how committed conversation messages are arranged.',optionPreview:{timeline:'stack',participants:'columns'},optionHelp:{timeline:'Messages appear in chronological order in one timeline.',participants:'Each round shows a separate column for each model participant.'}}],configSchema:{type:'object',additionalProperties:false}},
  config:z.object({layout:z.enum(['timeline','participants']).default('timeline')}).strict(),async execute(ctx){return {state:{type:STRUCTURED,value:state(ctx)}};}
};
export const conversationComponents=[conversationAppend,conversationProject,conversationViewer];
