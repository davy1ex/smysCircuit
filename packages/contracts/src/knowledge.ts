import {z} from 'zod';
const sensitivitySchema=z.enum(['normal','private']);

const identity=z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const name=z.string().trim().min(1).max(160);
export const profileSectionSchema=z.object({
  id:identity,name,content:z.string().max(200000),sensitivity:sensitivitySchema
}).strict();
export const profileDataSchema=z.object({
  name,sections:z.array(profileSectionSchema).max(100)
}).strict().refine(p=>new Set(p.sections.map(s=>s.id)).size===p.sections.length,'Duplicate section IDs')
  .refine(p=>new TextEncoder().encode(JSON.stringify(p)).byteLength<=400000,'Profile exceeds 400 KB');
export type ProfileData=z.infer<typeof profileDataSchema>;
export type ProfileSection=z.infer<typeof profileSectionSchema>;
export type HumanProfile=ProfileData & {id:string;revision:number};
export const profileExportSchema=z.object({format:z.literal('smys-human-profile'),version:z.literal(1),profile:profileDataSchema}).strict();
export const profileSourceSchema=z.object({profileId:z.string().max(100),sectionId:z.string().max(100),allowPrivate:z.boolean()}).strict();
export const fileSourceSchema=z.object({fileId:z.string().max(100),allowPrivate:z.boolean()}).strict();
export const chatKnowledgeSourceSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('profile'),profileId:identity,sectionId:identity,allowPrivate:z.boolean()}).strict(),
  z.object({kind:z.literal('file'),fileId:identity,allowPrivate:z.boolean()}).strict(),
  z.object({kind:z.literal('artifact'),artifactId:identity,revision:z.number().int().positive(),allowPrivate:z.literal(true)}).strict()
]);
export type ChatKnowledgeSource=z.infer<typeof chatKnowledgeSourceSchema>;
export const FILE_MAX_BYTES=128*1024;
export const fileDataSchema=z.object({
  name,content:z.string().max(FILE_MAX_BYTES),sensitivity:sensitivitySchema
}).strict().refine(f=>!/[\\/]/.test(f.name),'Use a filename without a path')
  .refine(f=>/\.(txt|md|markdown)$/i.test(f.name),'Select a text or Markdown file')
  .refine(f=>new TextEncoder().encode(f.content).byteLength<=FILE_MAX_BYTES,'File exceeds 128 KiB')
  .refine(f=>!f.content.includes('\0'),'Binary content is not supported');
export type LocalTextFile=z.infer<typeof fileDataSchema> & {id:string;revision:number;contentHash:string};
export type KnowledgeReference={kind:'profile'|'file'|'artifact';resourceId:string;sectionId?:string;revision:number;label:string;sensitivity:'normal'|'private'};
export const knowledgeProvenanceSchema=z.object({
  kind:z.enum(['profile','file','artifact']),resourceId:identity,sectionId:identity.optional(),revision:z.number().int().positive()
}).strict();
// A proposal is inert data. Applying it requires a separately authorized write component.
export const profileChangeSetSchema=z.object({
  profileId:identity,expectedRevision:z.number().int().positive(),
  changes:z.array(z.object({sectionId:identity,content:z.string().max(200000)}).strict()).min(1).max(100)
}).strict().refine(p=>new Set(p.changes.map(c=>c.sectionId)).size===p.changes.length,'Duplicate section changes');
export type ProfileChangeSet=z.infer<typeof profileChangeSetSchema>;
export const suggestedSections=['Identity','Occupation','Expertise','Interests','Worldview','Principles','Goals','Preferences','Constraints','Writing Style'] as const;

export const profileTargetSchema=z.object({
  profileId:z.string().max(100),allowPrivate:z.boolean(),
  mode:z.enum(['acquaintance','update']),objectives:z.string().max(2000),language:z.string().max(80)
}).strict();
export const knowledgeKindSchema=z.enum(['fact','preference','principle','goal','temporary','interpretation']);
export const draftChangeSchema=z.object({
  section:z.string().trim().min(1).max(160),content:z.string().max(200000),
  kind:knowledgeKindSchema,evidence:z.string().max(2000)
}).strict();
export const profileProposalChangeSchema=z.object({
  sectionId:identity,name,operation:z.enum(['update','add']),existing:z.string().max(200000),
  content:z.string().max(200000),sensitivity:sensitivitySchema,
  provenance:z.object({kind:knowledgeKindSchema,evidence:z.string().max(2000),round:z.number().int().min(0).max(1000)}).strict()
}).strict();
export const profileProposalSchema=z.object({
  profileId:identity,expectedRevision:z.number().int().positive(),
  changes:z.array(profileProposalChangeSchema).max(100)
}).strict().refine(p=>new Set(p.changes.map(c=>c.sectionId)).size===p.changes.length,'Duplicate section changes')
  .refine(p=>!p.changes.length || profileChangeSetSchema.safeParse({profileId:p.profileId,expectedRevision:p.expectedRevision,
    changes:p.changes.map(c=>({sectionId:c.sectionId,content:c.content}))}).success,'Invalid revision-bound changes');
export type ProfileProposal=z.infer<typeof profileProposalSchema>;
export const profileReviewActionSchema=z.object({
  action:z.literal('review-profile'),
  changes:z.array(z.object({sectionId:identity,content:z.string().max(200000)}).strict()).max(100)
}).strict().refine(p=>new Set(p.changes.map(c=>c.sectionId)).size===p.changes.length,'Duplicate section changes');
export const profileRefreshActionSchema=z.object({
  action:z.literal('refresh-profile'),changes:z.array(z.object({sectionId:identity,content:z.string().max(200000)}).strict()).max(100)
}).strict().refine(p=>new Set(p.changes.map(c=>c.sectionId)).size===p.changes.length,'Duplicate section changes');
export function approvedProfileProposal(proposal:ProfileProposal,action:z.infer<typeof profileReviewActionSchema>):ProfileProposal {
  const selected=new Map(action.changes.map(c=>[c.sectionId,c.content]));
  if([...selected.keys()].some(id=>!proposal.changes.some(c=>c.sectionId===id))) throw new Error('Unknown proposed section');
  return profileProposalSchema.parse({...proposal,changes:proposal.changes.filter(c=>selected.has(c.sectionId))
    .map(c=>({...c,content:selected.get(c.sectionId)!}))});
}

export const artifactSourceSchema=z.object({artifactId:identity,revision:z.number().int().positive()}).strict();
export const markdownProposalSchema=artifactSourceSchema.extend({content:z.string().max(200000)}).strict();
