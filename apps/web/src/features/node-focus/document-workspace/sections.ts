export type MarkdownSection={title:string;level:number;start:number;end:number};
// ATX headings outside fenced code blocks define sections, including their subheadings.
export function markdownSections(text:string):MarkdownSection[] {
  const headings:{title:string;level:number;start:number;body:number}[]=[];
  let offset=0,fence='';
  for(const line of text.split('\n')) {
    const marker=line.match(/^ {0,3}(`{3,}|~{3,})/);
    if(marker) {
      const token=marker[1]!;
      if(!fence) fence=token;
      else if(token[0]===fence[0] && token.length>=fence.length) fence='';
    } else if(!fence) {
      const heading=line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*\r?$/);
      if(heading) headings.push({title:heading[2]!,level:heading[1]!.length,start:offset,body:Math.min(text.length,offset+line.length+1)});
    }
    offset+=line.length+1;
  }
  return headings.map((h,i)=>({title:h.title,level:h.level,start:h.body,
    end:headings.slice(i+1).find(n=>n.level<=h.level)?.start ?? text.length}));
}
export function replaceSection(text:string,section:MarkdownSection,response:string) {
  const heading=text.slice(0,section.start).trimEnd().split('\n').at(-1)?.trim();
  let body=response.trim();
  if(body.split('\n')[0]?.trim()===heading) body=body.split('\n').slice(1).join('\n').trim();
  return text.slice(0,section.start)+'\n'+body+'\n\n'+text.slice(section.end);
}
