import {Icon} from '../../shared/icons.tsx';
import type {IconName} from '../../shared/icons.tsx';
type RailItem={label:string;icon:IconName;action:()=>void;active?:boolean;accessible?:string;disabled?:boolean;pending?:boolean};
export function WorkspaceRail({items}:{items:RailItem[]}) {
  return <nav className="workspace-rail" aria-label="Workspace navigation">
    {items.map(item=><button key={item.label} title={item.label} aria-label={item.accessible ?? item.label}
      aria-pressed={item.active} disabled={item.disabled} className={item.active?'rail-active':''} onClick={item.action}>
      <Icon name={item.icon} size={21}/><span>{item.label}</span>{item.pending && <i className="rail-pending"/>}
    </button>)}
  </nav>;
}
