import type { ComponentDocumentation } from '@circuits/contracts';

export function componentDoc(tags:string[],examples:string[],limitations:string[],sideEffects:string[]=[]):ComponentDocumentation {
  return {tags,examples,limitations,sideEffects,author:'SMYS Circuits',documentation:'docs/NODE_CATALOG.md'};
}
