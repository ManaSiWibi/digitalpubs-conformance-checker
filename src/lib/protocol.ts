import type { Profile } from './engines';
import type { Report } from './report';

export interface CheckRequest {
  file: File;
  profile: Profile;
}

export type CheckResponse = { report: Report } | { error: string };
