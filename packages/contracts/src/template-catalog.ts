export type TemplateCategory='Core'|'Applications'|'Laboratory'|'Playground';
export type TemplateStatus='primary'|'experimental'|'historical';
export type TemplateUseCase={
  category:TemplateCategory;
  status:TemplateStatus;
  scenario:string;
  audience:string;
  task:string;
  inputs:string[];
  outcome:string;
  limits:string[];
  distinction:string;
  replacement?:string;
};
