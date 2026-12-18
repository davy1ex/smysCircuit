import {writeFileSync} from 'node:fs';
import {files,readTemplate,templateCard} from '../apps/server/src/modules/workflows/templates/catalog.ts';
import {createRegistry} from '@circuits/components';
const registry=createRegistry();
const oldCore=['hello-intelligence','chat-reconstructed','multichat','document-analysis','personal-assistant','draft-critique-rewrite','model-comparison'];
const oldLab=['chatgpt-disassembled','controlled-amnesia','late-friend-amnesia','context-laboratory','temperature-bench','flip-flop-detector','personal-context-laboratory'];
const oldPlay=['genesis-machine','internet-argument-machine','broken-telephone','useless-messenger'];
const oldCategory=id=>oldCore.includes(id)?'Core':oldLab.includes(id)?'Laboratory':oldPlay.includes(id)?'Playground':'Applications';
const esc=s=>s.replaceAll('|','\\|');
const rows=[],sections=[];
for(const id of Object.keys(files)) {
  const graph=readTemplate(id),card=templateCard(id,registry),u=card.useCase;
  const oldName=id==='brain-gym'?'Brain Gym':id==='brain-gym-v3'?'Brain Gym v3':card.name;
  const placement=u.status==='historical'?'Archive · '+u.category:u.category;
  const replacement=u.replacement?' → '+u.replacement:'';
  rows.push('| '+esc(oldName)+' | '+oldCategory(id)+' | '+esc(card.name)+' · '+placement+' | '+esc(u.distinction+replacement)+' |');
  const counts=new Map();
  for(const node of graph.nodes) counts.set(node.type,(counts.get(node.type)??0)+1);
  const components=[...counts].map(([type,n])=>n+' × `'+type+'`').join(', ');
  sections.push('### '+card.name+' — `'+id+'`\n\n'+
    '- Placement and readiness — '+placement+' · '+u.status+'.\n'+
    '- Scenario — `'+u.scenario+'`.\n'+
    '- Audience — '+u.audience+'.\n'+
    '- Task — '+u.task+'\n'+
    '- Inputs — '+u.inputs.join(', ')+'.\n'+
    '- Result — '+u.outcome+'\n'+
    '- Limits — '+u.limits.join(' ')+'\n'+
    '- Distinction — '+u.distinction+(replacement?' Suggested successor: `'+u.replacement+'`.':'')+'\n'+
    '- Registered nodes — '+components+'.\n');
}
writeFileSync('docs/C006_2_2_CATALOG_AUDIT.md',
  '# C006.2.2 catalog audit\n\nGenerated from the current registry and curated use cases with `node --import tsx scripts/document-c00622.mjs`. Node counts describe the portable graphs, not completed runs. The previous category is the C006.2.1 gallery classification. Historical graphs remain addressable by their original IDs.\n\n'+
  '## Previous and current catalog\n\n| Previous name | Previous category | Current placement | Reason / distinction |\n| --- | --- | --- | --- |\n'+rows.join('\n')+
  '\n\n## Use cases and dependencies\n\n'+sections.join('\n')+
  '\n## Interpretation\n\nBrain Gym original uses a human interlock and model evaluation. v2 adds a bounded loop and numeric check. The current Brain Gym (v3 graph) uses adaptive interaction, typed routing and numeric checks. The old versions remain in the archive. Chat Reconstructed is the existing Chat with Memory graph, with explicit bounded conversation state. No second chat template was added. Controlled Amnesia compares opinion context; Late Friend adds identity context and remains available in the archive. Context Laboratory demonstrates general context assembly.\n\nThe position comparator is a reviewed community component registered with the application. Component Workshop registers reviewed source and saves configuration presets. Neither presets nor visual group frames execute nested workflows.\n');
