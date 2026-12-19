import {readFileSync} from 'node:fs';
import type {Workflow,ConversationState} from '@circuits/contracts';

export const youtubeTitle='YouTube production notebook — The hidden cost of always being online, from opening hook to final edit';
const openingShots=[
  'Wide shot at dawn. A quiet desk and an untouched cup of coffee.',
  'Close-up of a phone lighting up with three fictional notifications.',
  'The narrator reaches for the phone, then pauses.',
  'Cut to a screen recording of a crowded calendar.',
  'Voice-over asks how much attention a single alert costs.',
  'Show a simple timeline with one interruption highlighted.',
  'Return to the desk as the coffee cools.',
  'A title card introduces the experiment.',
  'Demonstrate turning off notifications for one hour.',
  'Hold on the empty notification tray for two seconds.',
  'Introduce the first interview question over room tone.',
  'Cut to the chapter card for the experiment.'
];
export const youtubeDraft='## Opening sequence\n\n'+
  openingShots.map((shot,i)=>'**Shot '+(i+1)+'.** '+shot).join('\n\n')+
  '\n\n```json\n'+JSON.stringify({scene:'opening',durationSeconds:24,shots:['wide desk','phone close-up'],audio:'room tone'},null,2)+'\n```\n\nEnd of sequence.';

export function youtubeChat():Workflow {
  const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8')) as Workflow;
  graph.name=youtubeTitle;
  const initial=graph.nodes.find(n=>n.id==='initial')!;
  const state=JSON.parse(String(initial.config.value)) as ConversationState;
  const topics=['opening hook','audience promise','visual rhythm','interview setup','sound design','chapter transition','closing question'];
  state.events=Array.from({length:56},(_,i)=>{
    const human=i%2===0,sequence=i+1,topic=topics[Math.floor(i/2)%topics.length]!;
    return {id:'youtube-'+sequence,sequence,turn:Math.floor(i/2)+1,sender:human?'human':'assistant',
      recipients:[human?'assistant':'human'],source:{artifactId:'youtube-artifact-'+sequence,nodeId:human?'receive':'append-assistant'},
      content:sequence===28 || sequence===55?youtubeDraft+'\n\nDraft marker '+sequence:
        human?'For the YouTube script, refine the '+topic+' in section '+(Math.floor(i/2)+1)+'.':
          '## '+topic+'\n\nKeep the narration concrete and show the audience a specific example. Draft '+sequence+'.'};
  });
  initial.config={...initial.config,value:JSON.stringify(state)};
  return graph;
}
