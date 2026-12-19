import {createContext,useContext,useState} from 'react';

export type CollectedFragment={chatId:string;runId?:string;eventId:string;chatName:string;sender:string;sequence:number;text:string;privateState:boolean};
export const fragmentKey=(f:Pick<CollectedFragment,'chatId'|'eventId'>)=>f.chatId+'/'+f.eventId;
type Collection={active:boolean;fragments:CollectedFragment[];start:()=>void;clear:()=>void;
  toggle:(f:CollectedFragment)=>void;edit:(key:string,text:string)=>void;remove:(key:string)=>void};
const Context=createContext<Collection|undefined>(undefined);
export function CollectionProvider({children}:{children:React.ReactNode}) {
  const [active,setActive]=useState(false),[fragments,setFragments]=useState<CollectedFragment[]>([]);
  const remove=(key:string)=>setFragments(old=>old.filter(f=>fragmentKey(f)!==key));
  const toggle=(f:CollectedFragment)=>setFragments(old=>old.some(x=>fragmentKey(x)===fragmentKey(f))
    ? old.filter(x=>fragmentKey(x)!==fragmentKey(f)) : [...old,f]);
  return <Context.Provider value={{active,fragments,start:()=>setActive(true),clear:()=>{setActive(false);setFragments([]);},
    toggle,remove,edit:(key,text)=>setFragments(old=>old.map(f=>fragmentKey(f)===key?{...f,text}:f))}}>{children}</Context.Provider>;
}
export function useCollection() {
  const value=useContext(Context);
  if(!value) throw new Error('Collection provider is required');
  return value;
}
