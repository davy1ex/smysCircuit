import type {ContextConfigDocument} from './data.ts';
import type {ChatKnowledgeSource,KnowledgeReference} from './knowledge.ts';

// The same selection becomes a registered source node in a chat snapshot.
export function knowledgeSourceNode(source:ChatKnowledgeSource) {
  const type=source.kind==='profile'?'core.human-profile':source.kind==='artifact'?'core.markdown-artifact':'core.local-text-file';
  const config=source.kind==='profile'?{profileId:source.profileId,sectionId:source.sectionId,allowPrivate:source.allowPrivate}:
    source.kind==='artifact'?{artifactId:source.artifactId,revision:source.revision}:{fileId:source.fileId,allowPrivate:source.allowPrivate};
  return {type,version:'1.0.0',config};
}

export function knowledgeSourceKey(source:ChatKnowledgeSource):string {
  return source.kind==='profile'?'profile:'+source.profileId+'/'+source.sectionId:
    source.kind==='file'?'file:'+source.fileId:'artifact:'+source.artifactId;
}

// Hashing stays at the caller's existing boundary. These fields also feed the local preview.
export function knowledgeDocumentFields(reference:KnowledgeReference,text:string):ContextConfigDocument {
  const {kind,resourceId,sectionId,label,sensitivity}=reference;
  return {sourceId:kind+':'+resourceId+(sectionId?'/'+sectionId:''),label:kind==='artifact'?label:label.slice(0,200),text,sensitivity};
}

export function selectChatDocument(sources:ChatKnowledgeSource[],artifactId:string,revision:number):ChatKnowledgeSource[] {
  const rest=sources.filter(s=>s.kind!=='artifact' || s.artifactId!==artifactId);
  if(rest.length>=10) throw new Error('Remove a context source before attaching another document.');
  return [...rest,{kind:'artifact',artifactId,revision,allowPrivate:true}];
}
