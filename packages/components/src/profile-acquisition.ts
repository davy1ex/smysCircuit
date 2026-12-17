import {z} from 'zod';
import {STRUCTURED,profileTargetSchema,profileProposalSchema,approvedProfileProposal,profileDataSchema,draftChangeSchema,structuredJsonSchema} from '@circuits/contracts';
import type {HumanProfile,ProfileProposal,Manifest} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition,ComponentContext} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

const port=(id:string,description:string,required=true)=>({id,type:STRUCTURED,description,required});
const base:Pick<Manifest,'version'|'category'|'behavior'|'capabilities'|'fields'|'defaults'|'configSchema'>={version:'1.0.0',category:'Knowledge',behavior:'pure',capabilities:[],fields:[],defaults:{},configSchema:{type:'object',additionalProperties:false}};
const empty=z.object({}).strict();
function object(ctx:ComponentContext,id:string):Record<string,unknown> {
  const v=ctx.inputs[id]?.[0];
  if(v?.type!==STRUCTURED || !v.value || typeof v.value!=='object' || Array.isArray(v.value)) throw new ComponentError('Expected object on '+id);
  return v.value as Record<string,unknown>;
}
const profileSchema=profileDataSchema.transform(p=>p); // Validate resource data separately from its identity.
function parseProfile(raw:unknown):HumanProfile {
  const v=z.object({id:z.string().min(1),revision:z.number().int().positive(),name:z.string(),sections:z.array(z.unknown())}).strict().parse(raw);
  return {...profileSchema.parse({name:v.name,sections:v.sections}),id:v.id,revision:v.revision};
}
export const profileSnapshot:ComponentDefinition={
  manifest:{...base,typeId:'core.profile-snapshot',label:'Profile Interview Source',resourceSource:'profile-snapshot',
    description:'Start an explicit interview draft from a selected local profile revision.',
    operator:[{id:'objectives',kind:'input',field:'objectives'},{id:'status',kind:'status'}],
    fields:[{key:'profileId',label:'Target profile',kind:'profile-target'},
      {key:'mode',label:'Interview mode',kind:'mode',options:['acquaintance','update']},
      {key:'objectives',label:'Interview objectives',kind:'text',multiline:true},
      {key:'language',label:'Preferred language',kind:'text'}],
    defaults:{profileId:'',allowPrivate:false,mode:'acquaintance',objectives:'',language:'English'},
    configSchema:{type:'object',properties:{profileId:{type:'string'},allowPrivate:{type:'boolean'},mode:{enum:['acquaintance','update']},objectives:{type:'string'},language:{type:'string'}},additionalProperties:false},
    inputs:[],outputs:[port('state','Explicit target revision and initial interview draft.')],
    documentation:componentDoc(['profile','interview','snapshot','knowledge'],['Select a local profile and connect state to Loop State.'],
      ['Private content requires explicit selection and separate authorization for remote inference. Snapshot is limited to 256 KiB.'])},
  config:profileTargetSchema,
  async execute(ctx) {
    const doc=ctx.services.knowledge?.[0];
    if(!doc) throw new ComponentError('Profile snapshot unavailable');
    const profile=parseProfile(JSON.parse(doc.text)),mode=ctx.config.mode;
    let question=mode==='update'?'What has changed in your work, goals or preferences since this profile was written?':
      'How would you describe yourself, your work and the things that matter to you? Share whatever feels useful.';
    if(String(ctx.config.language).toLowerCase()==='russian') question=mode==='update'
      ?'Что изменилось в вашей работе, целях или предпочтениях с момента обновления профиля?'
      :'Как бы вы описали себя, свою работу и то, что для вас важно? Расскажите о том, чем хотите поделиться.';
    return {state:{type:STRUCTURED,metadata:{sensitivity:doc.sensitivity,derivedFrom:[]},value:{
      profile,mode,objectives:ctx.config.objectives,language:ctx.config.language,question,feedback:'',round:0,done:false,
      changes:[],skippedTopics:[],preview:'',text:'',action:''
    }}};
  }
};
export const updateKnowledgeDraft:ComponentDefinition={
  manifest:{...base,typeId:'core.update-knowledge-draft',label:'Update Knowledge Draft',
    description:'Merge validated model suggestions into an explicit, nonpersistent interview draft.',
    inputs:[port('state','Current interview state.'),port('turn','Validated structured model turn.')],
    outputs:[port('result','Updated draft and next question.')],
    documentation:componentDoc(['knowledge','draft','interview','merge'],['Connect a structured model turn and the current state.'],
      ['Suggestions remain unconfirmed until review. Existing sections are preserved unless explicitly proposed for update.'])},
  config:empty,
  async execute(ctx) {
    const state=object(ctx,'state'),profile=parseProfile(state.profile),turn=z.object({
      question:z.string().min(1).max(10000),feedback:z.string().max(10000),language:z.string().max(80),
      done:z.boolean(),changes:z.array(draftChangeSchema).max(100)
    }).strict().parse(object(ctx,'turn'));
    const prior=profileProposalSchema.parse({profileId:profile.id,expectedRevision:profile.revision,changes:state.changes}).changes;
    const round=Number(state.round)+1;
    if(!Number.isInteger(round) || round<1 || round>1000) throw new ComponentError('Invalid interview round');
    const changes=new Map(prior.map(c=>[c.sectionId,c]));
    const seen=new Set<string>();
    for(const c of turn.changes) {
      const key=c.section.toLowerCase();
      if(seen.has(key)) throw new ComponentError('Duplicate proposed section');
      seen.add(key);
      // Empty model output cannot erase a section. A human may explicitly edit it in review.
      if(!c.content.trim()) continue;
      const matches=profile.sections.filter(s=>s.name.toLowerCase()===key);
      if(matches.length>1) throw new ComponentError('Ambiguous section name');
      const existing=matches[0];
      const priorChange=[...changes.values()].find(s=>s.name.toLowerCase()===key);
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
      const newId='custom-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
      const sectionId=existing?.id ?? priorChange?.sectionId ?? newId;
      if(existing?.content===c.content) {changes.delete(sectionId);continue;}
      changes.set(sectionId,{sectionId,name:existing?.name ?? c.section,operation:existing?'update':'add',
        existing:existing?.content ?? '',content:c.kind==='interpretation' && !c.content.startsWith('Unconfirmed interpretation:')?'Unconfirmed interpretation: '+c.content:c.content,sensitivity:existing?.sensitivity ?? 'private',
        provenance:{kind:c.kind,evidence:c.evidence,round}});
    }
    const proposed=profileProposalSchema.parse({profileId:profile.id,expectedRevision:profile.revision,changes:[...changes.values()]}).changes;
    const preview=proposed.map(c=>'**'+c.name+'**\n\n'+c.content+'\n\n('+c.provenance.kind+', unconfirmed)').join('\n\n');
    const result={...state,round,question:turn.question,feedback:turn.feedback,preview:preview?'### Collected draft\n\n'+preview:'',
      language:turn.language || state.language,done:state.action==='finish' || turn.done,changes:proposed,
      skippedTopics:state.action==='skip'?[...(Array.isArray(state.skippedTopics)?state.skippedTopics:[]),String(state.question)].slice(-30):state.skippedTopics,
      text:'',action:''};
    structuredJsonSchema.parse(result);
    return {result:{type:STRUCTURED,value:result}};
  }
};
export const profileProposal:ComponentDefinition={
  manifest:{...base,typeId:'core.profile-proposal',label:'Profile Change Proposal',
    description:'Build a revision-bound proposal from an explicit interview draft.',
    inputs:[port('state','Interview draft with target profile and proposed sections.')],outputs:[port('proposal','Inert proposed profile changes.')],
    documentation:componentDoc(['profile','proposal','revision'],['Connect a finished knowledge draft to section review.'],['Produces inert data. No profile is written.'])},
  config:empty,
  async execute(ctx) {
    const state=object(ctx,'state'),profile=parseProfile(state.profile);
    const value=profileProposalSchema.parse({profileId:profile.id,expectedRevision:profile.revision,changes:state.changes});
    return {proposal:{type:STRUCTURED,value}};
  }
};
export const reviewProfile:ComponentDefinition={
  manifest:{...base,typeId:'core.review-profile-changes',label:'Review Profile Changes',behavior:'human',profileApproval:true,
    operator:[{id:'interaction',kind:'human'},{id:'status',kind:'status'}],
    description:'Review, edit and select revision-bound profile changes for explicit approval.',
    inputs:[port('proposal','Inert profile proposal to review.')],outputs:[port('approved','Exact selected and edited changes approved by the operator.')],
    documentation:componentDoc(['profile','human','review','approval'],['Connect a profile proposal before Apply Profile Changes.'],
      ['Approval is single-use and bound to this run. Rejection stops the run.'],['Persists the review request and action in local run history.'])},
  config:empty,async execute(){throw new ComponentError('Human review required');},
  async requestInteraction(ctx) {
    const proposal=profileProposalSchema.parse(object(ctx,'proposal'));
    return {kind:'human',mode:'review',value:{type:STRUCTURED,value:proposal},profileReview:proposal};
  },
  async resume(_ctx,request,action) {
    if(!request.profileReview || action.action!=='review-profile') throw new ComponentError('Explicit profile review required');
    const value=approvedProfileProposal(profileProposalSchema.parse(request.profileReview),action);
    return {approved:{type:STRUCTURED,value}};
  }
};
export const applyProfile:ComponentDefinition={
  manifest:{...base,typeId:'core.apply-profile-changes',label:'Apply Profile Changes',behavior:'sink',profileWrite:true,
    description:'Apply the exact changes approved by a connected profile review.',
    inputs:[port('approved','Direct output of Review Profile Changes.')],
    outputs:[port('result','Applied profile ID, revision and change count.')],
    documentation:componentDoc(['profile','write','approval','persistence'],['Connect directly to Review Profile Changes.'],
      ['Requires a current-run approval and matching revision. No general database access.'],['Updates the selected local profile transactionally and records an approval receipt.'])},
  config:empty,async execute(ctx) {
    if(!ctx.services.applyProfileChanges) throw new ComponentError('Authorized profile application unavailable');
    const proposal:ProfileProposal=profileProposalSchema.parse(object(ctx,'approved'));
    return {result:{type:STRUCTURED,value:ctx.services.applyProfileChanges(proposal)}};
  }
};
export const profileAcquisitionComponents=[profileSnapshot,updateKnowledgeDraft,profileProposal,reviewProfile,applyProfile];
