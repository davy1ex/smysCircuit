import {z} from 'zod';
import {NUMBER,BOOLEAN,numberConfig} from '@circuits/contracts';
import type {ComponentDefinition} from '@circuits/component-sdk';

export const booleanConfig=z.object({value:z.boolean()}).strict();
const base={version:'1.0.0',category:'Sources',behavior:'pure',capabilities:[],inputs:[]} as const;
export const numberComponent:ComponentDefinition={
  manifest:{...base,capabilities:[],inputs:[],typeId:'core.number',label:'Number',description:'Finite numeric source',
    operator:[{id:'value',kind:'input',field:'value',editor:'number'}],outputs:[{id:'number',type:NUMBER}],defaults:{value:0},fields:[
      {key:'value',label:'Value',kind:'number'},{key:'min',label:'Minimum',kind:'number'},
      {key:'max',label:'Maximum',kind:'number'},{key:'step',label:'Step',kind:'number'},
      {key:'slider',label:'Show slider',kind:'boolean'}],
    configSchema:{type:'object',properties:{value:{type:'number'},min:{type:'number'},max:{type:'number'},step:{type:'number',exclusiveMinimum:0},slider:{type:'boolean'}},required:['value'],additionalProperties:false}},
  config:numberConfig,async execute(ctx){return {number:{type:NUMBER,value:numberConfig.parse(ctx.config).value}};}
};
export const booleanComponent:ComponentDefinition={
  manifest:{...base,capabilities:[],inputs:[],typeId:'core.boolean',label:'Boolean',description:'Explicit Boolean source',
    operator:[{id:'value',kind:'input',field:'value',editor:'boolean'}],outputs:[{id:'boolean',type:BOOLEAN}],defaults:{value:false},fields:[{key:'value',label:'Value',kind:'boolean'}],
    configSchema:{type:'object',properties:{value:{type:'boolean'}},required:['value'],additionalProperties:false}},
  config:booleanConfig,async execute(ctx){return {boolean:{type:BOOLEAN,value:booleanConfig.parse(ctx.config).value}};}
};
