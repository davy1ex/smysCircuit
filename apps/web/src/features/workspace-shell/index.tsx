import {Icon} from '../../shared/icons.tsx';
import type {IconName} from '../../shared/icons.tsx';

export type RailMode='expanded'|'compact'|'hidden';
type RailItem={label:string;icon:IconName;action:()=>void;active?:boolean;accessible?:string;disabled?:boolean;pending?:boolean};
export function WorkspaceRail({items,mode,change}:{items:RailItem[];mode:RailMode;change:(mode:RailMode)=>void}) {
  if(mode==='hidden') return null;
  return <nav className={'workspace-rail '+mode} aria-label="Workspace navigation">
    <button className="rail-toggle" aria-label={mode==='expanded'?'Collapse sidebar':'Expand sidebar'}
      title={mode==='expanded'?'Collapse sidebar':'Expand sidebar'} onClick={()=>change(mode==='expanded'?'compact':'expanded')}>
      <Icon name="panel" size={19}/>{mode==='expanded' && <span>Collapse</span>}
    </button>
    {items.map(item=><button key={item.label} title={item.label} aria-label={item.accessible ?? item.label}
      aria-pressed={item.active} disabled={item.disabled} className={item.active?'rail-active':''} onClick={item.action}>
      <Icon name={item.icon} size={21}/>{mode==='expanded' && <span>{item.label}</span>}{item.pending && <i className="rail-pending"/>}
    </button>)}
  </nav>;
}
