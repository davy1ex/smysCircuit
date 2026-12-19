import {MarkdownLibrary} from '../../markdown-artifacts/library.ts';
import {randomUUID,createHash} from 'node:crypto';
import {artifactSourceSchema,profileDataSchema,profileExportSchema,fileDataSchema,profileSourceSchema,fileSourceSchema,profileTargetSchema,profileProposalSchema,suggestedSections} from '@circuits/contracts';
import type {HumanProfile,LocalTextFile,KnowledgeReference,ProfileData,ProfileProposal} from '@circuits/contracts';
import type {Store} from '../../../shared/store.ts';
import type {KnowledgeResolver,ResolvedKnowledge} from '../domain/port.ts';
import {SafeError} from '../../../shared/errors.ts';

const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
type Row={id:string;revision:number;body:string};

export class KnowledgeLibrary implements KnowledgeResolver {
  readonly markdown:MarkdownLibrary;
  constructor(private store:Store) {this.markdown=new MarkdownLibrary(store);}
  private rows(table:'human_profiles'|'knowledge_files'):Row[] {
    return this.store.db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all() as Row[];
  }
  private row(table:'human_profiles'|'knowledge_files',id:string):Row {
    const row=this.store.db.prepare('SELECT * FROM '+table+' WHERE id=?').get(id) as Row|undefined;
    if(!row) throw new SafeError('RESOURCE_MISSING','Knowledge resource is unavailable. Select a local resource.',404);
    return row;
  }
  private save(table:'human_profiles'|'knowledge_files',body:unknown,id?:string,revision?:number):string {
    const key=id ?? randomUUID();
    if(id) {
      this.row(table,id);
      const result=this.store.db.prepare('UPDATE '+table+' SET revision=revision+1,body=? WHERE id=? AND revision=?').run(JSON.stringify(body),id,revision ?? -1);
      if(!result.changes) throw new SafeError('STALE','Resource changed. Reload before saving.',409);
    } else this.store.db.prepare('INSERT INTO '+table+' VALUES (?,?,?)').run(key,1,JSON.stringify(body));
    return key;
  }
  private remove(table:'human_profiles'|'knowledge_files',id:string,revision:number) {
    this.row(table,id);
    if(!this.store.db.prepare('DELETE FROM '+table+' WHERE id=? AND revision=?').run(id,revision).changes)
      throw new SafeError('STALE','Resource changed. Reload before deleting.',409);
  }
  profiles():HumanProfile[] {return this.rows('human_profiles').map(r=>({...profileDataSchema.parse(JSON.parse(r.body)),id:r.id,revision:r.revision}));}
  profile(id:string):HumanProfile {
    const r=this.row('human_profiles',id);return {...profileDataSchema.parse(JSON.parse(r.body)),id:r.id,revision:r.revision};
  }
  createProfile(name:string,data?:ProfileData):HumanProfile {
    const body=profileDataSchema.parse(data ?? {name,sections:suggestedSections.map(name=>({id:randomUUID(),name,content:'',sensitivity:'private'}))});
    return this.profile(this.save('human_profiles',body));
  }
  updateProfile(id:string,revision:number,data:unknown):HumanProfile {
    this.save('human_profiles',profileDataSchema.parse(data),id,revision);return this.profile(id);
  }
  rebase(raw:ProfileProposal):ProfileProposal {
    const proposal=profileProposalSchema.parse(raw),p=this.profile(proposal.profileId);
    const changes=proposal.changes.map(c=>{
      const current=p.sections.find(s=>s.id===c.sectionId);
      if(c.operation==='update' && !current) throw new SafeError('CONFLICT','A proposed section was deleted. Reject and start a new review.',409);
      if(c.operation==='add' && (current || p.sections.some(s=>s.name.toLowerCase()===c.name.toLowerCase())))
        throw new SafeError('CONFLICT','A proposed new section now exists. Reject and start a new review.',409);
      return current ? {...c,name:current.name,existing:current.content,sensitivity:current.sensitivity} : c;
    });
    return profileProposalSchema.parse({...proposal,expectedRevision:p.revision,changes});
  }
  apply(raw:ProfileProposal,approval:{interactionId:string;runId:string}) {
    const proposal=profileProposalSchema.parse(raw);
    let result:{profileId:string;revision:number;changed:number;alreadyApplied:boolean};
    this.store.transaction(()=>{
      const previous=this.store.db.prepare('SELECT run_id,proposal,result FROM profile_applications WHERE interaction_id=?')
        .get(approval.interactionId) as {run_id:string;proposal:string;result:string}|undefined;
      if(previous) {
        if(previous.run_id!==approval.runId || previous.proposal!==JSON.stringify(proposal))
          throw new SafeError('APPROVAL','Approval receipt does not match',409);
        result={...JSON.parse(previous.result),alreadyApplied:true};return;
      }
      const p=this.profile(proposal.profileId);
      if(p.revision!==proposal.expectedRevision) throw new SafeError('STALE','Profile changed. Draft preserved. Review against the current profile.',409);
      const sections=structuredClone(p.sections);
      for(const c of proposal.changes) {
        const index=sections.findIndex(s=>s.id===c.sectionId);
        if(c.operation==='update') {
          const s=sections[index];
          if(!s || s.name!==c.name || s.content!==c.existing || s.sensitivity!==c.sensitivity)
            throw new SafeError('STALE','Profile section changed. Review the draft again.',409);
          sections[index]={...s,content:c.content};
        } else {
          if(index>=0 || c.existing || sections.some(s=>s.name.toLowerCase()===c.name.toLowerCase()))
            throw new SafeError('CONFLICT','A proposed section already exists.',409);
          sections.push({id:c.sectionId,name:c.name,content:c.content,sensitivity:c.sensitivity});
        }
      }
      const body=profileDataSchema.parse({name:p.name,sections});

      if(proposal.changes.length) this.save('human_profiles',body,p.id,p.revision);
      result={profileId:p.id,revision:p.revision+(proposal.changes.length?1:0),changed:proposal.changes.length,alreadyApplied:false};
      this.store.db.prepare('INSERT INTO profile_applications VALUES (?,?,?,?)')
        .run(approval.interactionId,approval.runId,JSON.stringify(proposal),JSON.stringify(result));
    });
    return result!;
  }
  deleteProfile(id:string,revision:number) {this.remove('human_profiles',id,revision);}
  exportProfile(id:string) {
    const {name,sections}=this.profile(id);
    return profileExportSchema.parse({format:'smys-human-profile',version:1,profile:{name,sections}});
  }
  importProfile(raw:unknown) {
    const {profile}=profileExportSchema.parse(raw);
    // New resource and section IDs prevent accidental reconnection to an existing profile.
    return this.createProfile(profile.name,{name:profile.name,sections:profile.sections.map(s=>({...s,id:randomUUID()}))});
  }
  private fileRow(r:Row):LocalTextFile {
    const data=fileDataSchema.parse(JSON.parse(r.body));
    return {...data,id:r.id,revision:r.revision,contentHash:hash(data.content)};
  }
  files():LocalTextFile[] {return this.rows('knowledge_files').map(r=>this.fileRow(r));}
  file(id:string):LocalTextFile {return this.fileRow(this.row('knowledge_files',id));}
  saveFile(raw:unknown,id?:string,revision?:number):LocalTextFile {
    return this.file(this.save('knowledge_files',fileDataSchema.parse(raw),id,revision));
  }
  deleteFile(id:string,revision:number) {this.remove('knowledge_files',id,revision);}
  resolve(kind:'profile'|'file'|'profile-snapshot'|'artifact',config:Record<string,unknown>):ResolvedKnowledge {
    if(kind==='artifact') {
      const c=artifactSourceSchema.parse(config);return this.markdown.resolve(c.artifactId,c.revision);
    }
    let reference:KnowledgeReference,content:string;
    if(kind==='profile-snapshot') {
      const c=profileTargetSchema.parse(config),p=this.profile(c.profileId);
      const sensitive=p.sections.some(s=>s.sensitivity==='private' && !!s.content.trim());
      if(sensitive && !c.allowPrivate) throw new SafeError('PRIVATE_SELECTION','Explicitly enable private profile content.',403);
      reference={kind:'profile',resourceId:p.id,revision:p.revision,label:p.name,sensitivity:'private'};
      content=JSON.stringify(p);
      const doc={sourceId:'profile:'+p.id,label:p.name,text:content,sensitivity:reference.sensitivity,contentHash:hash(content)};
      return {reference,context:[{...doc,provenance:{kind:'profile',resourceId:p.id,revision:p.revision}}]};
    }
    if(kind==='profile') {
      const c=profileSourceSchema.parse(config);
      const p=this.profile(c.profileId),s=p.sections.find(s=>s.id===c.sectionId);
      if(!s) throw new SafeError('SECTION_MISSING','Selected profile section was deleted or is unavailable.',422);
      if(s.sensitivity==='private' && !c.allowPrivate) throw new SafeError('PRIVATE_SELECTION','Explicitly enable the selected private section.',403);
      reference={kind,resourceId:p.id,sectionId:s.id,revision:p.revision,label:p.name+' / '+s.name,sensitivity:s.sensitivity};
      content=s.content;
    } else {
      const c=fileSourceSchema.parse(config),f=this.file(c.fileId);
      if(f.sensitivity==='private' && !c.allowPrivate) throw new SafeError('PRIVATE_SELECTION','Explicitly enable the selected private file.',403);
      reference={kind,resourceId:f.id,revision:f.revision,label:f.name,sensitivity:f.sensitivity};content=f.content;
    }
    const sourceId=kind+':'+reference.resourceId+(reference.sectionId?'/'+reference.sectionId:'');
    const doc={sourceId,label:reference.label.slice(0,200),text:content,sensitivity:reference.sensitivity,contentHash:hash(content)};
    return {reference,context:[{...doc,provenance:{kind,resourceId:reference.resourceId,sectionId:reference.sectionId,revision:reference.revision}}]};
  }
}
