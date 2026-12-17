import {profileSourceSchema,fileSourceSchema} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

export const knowledgeComponents:ComponentDefinition[]=[
  {
    manifest:{typeId:'core.human-profile',version:'1.0.0',label:'Human Profile',category:'Sources',
      description:'Resolve one explicitly selected section of a local human profile.',
      behavior:'pure',capabilities:[],resourceSource:'profile',inputs:[],
      outputs:[{id:'context',type:'context',description:'Selected section with revision and sensitivity provenance.'}],
      defaults:{profileId:'',sectionId:'',allowPrivate:false},
      fields:[{key:'profileId',label:'Profile and section',kind:'profile-source'}],
      configSchema:{type:'object',properties:{profileId:{type:'string'},sectionId:{type:'string'},allowPrivate:{type:'boolean'}},required:['profileId','sectionId','allowPrivate'],additionalProperties:false},
      documentation:componentDoc(['profile','personal','knowledge','context'],['Select a profile and one section, then connect Context to an inference or Merge Context.'],['Private sections require explicit selection and external transfer approval. References remain local.'])},
    config:profileSourceSchema,
    async execute(ctx){if(!ctx.services.knowledge) throw new ComponentError('Profile resource unavailable');return {context:{type:'context',value:ctx.services.knowledge}};}
  },
  {
    manifest:{typeId:'core.local-text-file',version:'1.0.0',label:'Local Text File',category:'Sources',
      description:'Resolve an explicitly selected local text or Markdown resource.',
      behavior:'pure',capabilities:[],resourceSource:'file',inputs:[],
      outputs:[{id:'context',type:'context',description:'Selected file contents with revision and sensitivity provenance.'}],
      defaults:{fileId:'',allowPrivate:false},
      fields:[{key:'fileId',label:'Local file',kind:'file-source'}],
      configSchema:{type:'object',properties:{fileId:{type:'string'},allowPrivate:{type:'boolean'}},required:['fileId','allowPrivate'],additionalProperties:false},
      documentation:componentDoc(['file','markdown','local','context'],['Import a text or Markdown file in Knowledge and select it here.'],['Files are explicitly reselected to refresh. Maximum 128 KiB. No folder access.'])},
    config:fileSourceSchema,
    async execute(ctx){if(!ctx.services.knowledge) throw new ComponentError('File resource unavailable');return {context:{type:'context',value:ctx.services.knowledge}};}
  }
];
