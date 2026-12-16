import type {FailureDiagnostic} from '@circuits/contracts';
export class SafeError extends Error {
  constructor(public code: string, message: string, public status = 400, public diagnostic?:Omit<FailureDiagnostic,'code'>) { super(message); }
}
export function safeMessage(error: unknown): string {
  return error instanceof SafeError ? error.message : 'Operation failed safely';
}
