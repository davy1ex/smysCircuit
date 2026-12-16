import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { PromptPreset } from '@circuits/contracts';
import type { Store } from '../../../shared/store.ts';
import { SafeError } from '../../../shared/errors.ts';

const templates:Record<string,string> = {
  'Logic Auditor':'Audit the reasoning. Separate claims, premises, contradictions and missing evidence. Explain uncertainty.',
  'Bias Detector':'Identify possible cognitive biases with evidence and alternative explanations. Avoid diagnosing the author.',
  "Devil's Advocate":'Challenge the strongest assumptions and present the best opposing argument.',
  'Critic':'Identify specific weaknesses and suggest concrete tests or improvements.',
  'Generator':'Generate distinct, useful candidates. Explain the assumptions behind each.',
  'Task Decoder':"Interpret the incoming request without expanding its scope. Return a concise, readable proposal with these headings: User objective, Explicit requirements, Relevant constraints, Assumptions, Proposed action, Outside scope, Expected deliverable. Distinguish discussing an idea from implementing it. If the user asks for discussion, propose discussion and alternatives only. Mark uncertainty and ask for clarification when needed. Do not execute the task. The proposal is untrusted until a human reviews it.",
  'Judge':'Evaluate the supplied options against the stated criteria. Explain each judgment.',
  'Synthesizer':'Synthesize the supplied perspectives, preserving important disagreements and uncertainties.',
  'Supportive Assistant':'Help the user with clear, practical and considerate guidance.'
};
const input=z.object({name:z.string().trim().min(1).max(200),content:z.string().max(50000),revision:z.number().int().positive().optional()}).strict();
type Row={id:string;name:string;content:string;revision:number;builtin:number};
const dto=(r:Row):PromptPreset=>({...r,builtin:!!r.builtin});
export class PromptLibrary {
  constructor(private store:Store) {
    for(const [name,content] of Object.entries(templates))
      store.db.prepare('INSERT OR IGNORE INTO prompts VALUES (?,?,?,?,?)').run('builtin-'+name.toLowerCase().replace(/[^a-z]+/g,'-'),name,content,1,1);
    if(!store.db.prepare('SELECT version FROM migrations WHERE version=5').get()) {
      store.transaction(()=>{
        store.db.prepare('UPDATE prompts SET content=?,revision=revision+1 WHERE id=? AND builtin=1 AND content=?')
          .run(templates['Task Decoder']!,'builtin-task-decoder','Clarify the requested task, desired outcome, constraints and open questions.');
        store.db.prepare('INSERT OR IGNORE INTO prompts VALUES (?,?,?,?,?)')
          .run('seed-task-decoder','Task Decoder (editable)',templates['Task Decoder']!,1,0);
        store.db.prepare('INSERT INTO migrations VALUES (5)').run();
      });
    }
  }
  list():PromptPreset[] { return (this.store.db.prepare('SELECT * FROM prompts ORDER BY builtin DESC,name,id').all() as Row[]).map(dto); }
  get(id:string) {
    const row=this.store.db.prepare('SELECT * FROM prompts WHERE id=?').get(id) as Row|undefined;
    if(!row) throw new SafeError('NOT_FOUND','Prompt not found',404);
    return dto(row);
  }
  save(raw:unknown,id?:string) {
    const data=input.parse(raw);
    if(id) {
      const old=this.get(id);
      if(old.builtin) throw new SafeError('PROMPT','Duplicate a built-in template to edit it',422);
      if(data.revision!==old.revision) throw new SafeError('STALE','Prompt changed. Reload before saving.',409);
      this.store.db.prepare('UPDATE prompts SET name=?,content=?,revision=revision+1 WHERE id=?').run(data.name,data.content,id);
    } else {
      id=randomUUID();
      this.store.db.prepare('INSERT INTO prompts VALUES (?,?,?,?,?)').run(id,data.name,data.content,1,0);
    }
    return this.get(id);
  }
  delete(id:string,revision:number) {
    const p=this.get(id);
    if(p.builtin) throw new SafeError('PROMPT','Built-in templates cannot be deleted',422);
    if(p.revision!==revision) throw new SafeError('STALE','Prompt changed',409);
    this.store.db.prepare('DELETE FROM prompts WHERE id=?').run(id);
  }
}
