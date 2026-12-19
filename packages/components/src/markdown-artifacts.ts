import {artifactSourceSchema,markdownProposalSchema,STRUCTURED} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

export const markdownArtifactComponents:ComponentDefinition[]=[
  {
    manifest:{typeId:'core.markdown-artifact',version:'1.0.0',label:'Markdown Artifact Version',category:'Sources',
      description:'Read one pinned version of a local Markdown document.',behavior:'pure',capabilities:[],resourceSource:'artifact',
      inputs:[],outputs:[{id:'text',type:'text',description:'Pinned Markdown content.'},{id:'context',type:'context',description:'Document with version provenance and sensitivity.'}],
      defaults:{artifactId:'',revision:1},fields:[{key:'artifactId',label:'Artifact ID',kind:'text'},{key:'revision',label:'Version',kind:'number',min:1,step:1}],
      configSchema:{type:'object',properties:{artifactId:{type:'string'},revision:{type:'number'}},required:['artifactId','revision'],additionalProperties:false},
      documentation:componentDoc(['markdown','artifact','version'],['Select an artifact ID and version, then connect text to Markdown Viewer.'],['Reads local saved versions only. Document sensitivity follows its stored classification.'])},
    config:artifactSourceSchema,
    async execute(ctx) {
      const doc=ctx.services.knowledge?.[0];
      if(!doc) throw new ComponentError('Markdown version unavailable');
      return {text:{type:'text',value:doc.text,metadata:{sensitivity:doc.sensitivity,derivedFrom:[]}},context:{type:'context',value:[doc]}};
    }
  },
  {
    manifest:{typeId:'core.markdown-proposal',version:'1.0.0',label:'Prepare Markdown Proposal',category:'Data',
      description:'Prepare an inert revision-bound Markdown change for manual review.',behavior:'pure',capabilities:[],
      inputs:[{id:'text',type:'text',required:true,description:'Proposed full document Markdown.'}],
      outputs:[{id:'proposal',type:STRUCTURED,description:'Document ID, base revision and proposed content.'}],
      defaults:{artifactId:'',revision:1},fields:[{key:'artifactId',label:'Artifact ID',kind:'text'},{key:'revision',label:'Base version',kind:'number',min:1,step:1}],
      configSchema:{type:'object',properties:{artifactId:{type:'string'},revision:{type:'number'}},required:['artifactId','revision'],additionalProperties:false},
      documentation:componentDoc(['markdown','proposal','review'],['Connect proposed text and inspect the structured result. Apply the changes in the artifact editor.'],['This node never writes documents.'])},
    config:artifactSourceSchema,
    async execute(ctx) {
      const text=ctx.inputs.text?.[0]?.value;
      const proposal=markdownProposalSchema.parse({...ctx.config,content:text});
      return {proposal:{type:STRUCTURED,value:proposal}};
    }
  }
];
