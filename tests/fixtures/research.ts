import {normalizeSearch} from '../../apps/server/src/modules/research/gateway.ts';
import type {ResearchGateway} from '../../apps/server/src/modules/research/gateway.ts';

export const researchFixture:ResearchGateway={
  async search(config,signal) {
    signal.throwIfAborted();
    if(config.query==='provider failure') throw new Error('Fixture provider unavailable');
    return normalizeSearch(config,{web:{results:[
      {title:'Thinking discussion',url:'https://www.reddit.com/r/learning/comments/example',description:'Discussion of practice about '+config.query,page_age:'2025-05-01'},
      {title:'Unavailable discussion',url:'https://www.reddit.com/r/learning/comments/unavailable',description:'Snippet only about '+config.query},
      {title:'Other site',url:'https://example.org/article',description:'Other text',page_age:'2020-01-01'}
    ]}});
  },
  async read(url,signal) {
    signal.throwIfAborted();
    if(url.includes('unavailable')) throw new Error('HTTP 403');
    if(url.includes('slow')) await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(resolve,30000);
      signal.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason);},{once:true});
    });
    return 'Practice discussions describe feedback and deliberate reflection.';
  }
};
