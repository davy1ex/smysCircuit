import type { RequestRuntimeEvidence, RuntimeLimits } from '@circuits/contracts';

// Bound transport overhead separately from the visible output. SSE framing and
// reasoning deltas can greatly exceed the size of the committed text.
export function resolveRequestRuntime(limits:RuntimeLimits,stream:boolean,deadlineOverrideMs?:number):RequestRuntimeEvidence {
  return {
    requestDeadlineMs:deadlineOverrideMs ?? limits.requestDeadlineSeconds*1000,
    streamInactivityMs:stream ? limits.streamInactivitySeconds*1000 : null,
    maxResponseBytes:stream ? 16*1024*1024 : 1024*1024,
    maxFrameBytes:stream ? 1024*1024 : null,
    maxOutputBytes:256*1024
  };
}

export type RuntimeClock = {
  now:()=>number;
  set:(fn:()=>void,ms:number)=>unknown;
  clear:(timer:unknown)=>void;
};
const realClock:RuntimeClock={now:()=>performance.now(),set:(fn,ms)=>setTimeout(fn,ms),clear:t=>clearTimeout(t as ReturnType<typeof setTimeout>)};

// Both timers belong to one HTTP call. Only generation progress resets inactivity.
export class CallLimits {
  private readonly controller=new AbortController();
  private readonly start:number;
  private total:unknown;
  private idle:unknown;
  private progressed=false;
  private lastProgress:number;
  private readonly deadlineMs:number;
  reason?:'REQUEST_DEADLINE'|'STREAM_INACTIVITY';
  get signal() {return this.controller.signal;}
  get elapsedMs() {return Math.max(0,Math.round(this.clock.now()-this.start));}
  get phase() {return this.progressed?'streaming' as const:'first-response' as const;}
  constructor(private limits:RuntimeLimits,stream:boolean,private clock:RuntimeClock=realClock,deadlineOverrideMs?:number) {
    this.start=clock.now();
    this.lastProgress=this.start;
    this.deadlineMs=deadlineOverrideMs ?? limits.requestDeadlineSeconds*1000;
    this.streaming=stream;
    this.total=clock.set(()=>this.abort('REQUEST_DEADLINE'),this.deadlineMs);
    if(stream) this.armIdle();
  }
  private readonly streaming:boolean;
  check() {
    if(this.signal.aborted) return;
    const time=this.clock.now();
    if(time-this.start>=this.deadlineMs) this.abort('REQUEST_DEADLINE');
    else if(this.streaming && time-this.lastProgress>=this.limits.streamInactivitySeconds*1000) this.abort('STREAM_INACTIVITY');
  }
  private abort(reason:NonNullable<CallLimits['reason']>) {
    if(this.signal.aborted) return;
    this.reason=reason; this.controller.abort();
  }
  private armIdle() {
    if(this.idle!==undefined) this.clock.clear(this.idle);
    this.idle=this.clock.set(()=>this.abort('STREAM_INACTIVITY'),this.limits.streamInactivitySeconds*1000);
  }
  progress() {
    this.check();
    if(this.signal.aborted) return;
    this.progressed=true;
    this.lastProgress=this.clock.now();
    this.armIdle();
  }
  dispose() {
    this.clock.clear(this.total);
    if(this.idle!==undefined) this.clock.clear(this.idle);
  }
}

export function abortable<T>(operation:Promise<T>,signal:AbortSignal):Promise<T> {
  return new Promise((resolve,reject)=>{
    const abort=()=>{cleanup();reject(new Error('Aborted'));};
    const cleanup=()=>signal.removeEventListener('abort',abort);
    operation.then(v=>{cleanup();resolve(v);},e=>{cleanup();reject(e);});
    if(signal.aborted) abort(); else signal.addEventListener('abort',abort,{once:true});
  });
}
