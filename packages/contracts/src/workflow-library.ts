export type PreviewColor='cyan'|'violet'|'amber'|'neutral'|'green'|'red';
export type PreviewBox={x:number;y:number;width:number;height:number;color:PreviewColor;unknown?:boolean};
export type WorkflowPreview={
  version:1; state:'graph'|'empty'|'unavailable';
  nodes:PreviewBox[]; groups:PreviewBox[]; loops:Omit<PreviewBox,'color'>[];
  edges:{source:number;target:number;enabled:boolean;color:PreviewColor}[];
};
export type WorkflowCard={
  id:string; revision:number; name:string; description:string;
  favorite:boolean; modifiedAt:string|null; openedAt:string|null; preview:WorkflowPreview;
};
