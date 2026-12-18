import type {CSSProperties} from 'react';

export type ExcerptTurn={speaker:string;text:string;kind:'human'|'assistant'};
export type ExcerptParticipant={name:string;text:string;color:string};

// Static excerpts share the message and participant styling of the conversation view.
export function ConversationExcerpt({turns}:{turns:ExcerptTurn[]}) {
  return <div className="tpl-timeline">{turns.map((t,i)=><div key={i}
    className={'conversation-message excerpt-message '+(t.kind==='human'?'from-human':'from-model')}>
    <strong>{t.speaker}</strong><span>{t.text}</span>
  </div>)}</div>;
}

export function ParticipantExcerpt({participants}:{participants:ExcerptParticipant[]}) {
  return <div className="tpl-participants">{participants.map(p=><div key={p.name} className="conversation-panel excerpt-panel"
    style={{'--participant-color':p.color} as CSSProperties}>
    <strong>{p.name}</strong><span>{p.text}</span>
  </div>)}</div>;
}
