import {createContext,useContext} from 'react';
import type {SettingsRecord,Workflow} from '@circuits/contracts';

export type SettingsContextValue={
  record:SettingsRecord;ready:boolean;category?:string;
  open:(category?:string,budget?:Workflow['budget'])=>void;close:()=>void;
};
export const SettingsContext=createContext<SettingsContextValue|undefined>(undefined);
export function useSettings() {
  const value=useContext(SettingsContext);
  if(!value) throw new Error('Settings provider is required');
  return value;
}
