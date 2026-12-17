import {profileSourceSchema} from '@circuits/contracts';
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
  }
];
