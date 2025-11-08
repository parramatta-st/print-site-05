export type MaterialType = 'Lesson' | 'Revision' | 'Homework' | 'Assessment';
export interface Material {
  id: number;
  subject: string;
  topic: string;
  year: string;
  type: MaterialType;
  path?: string;
}
export interface Health { ok: boolean; printer?: string; materials?: number; [k: string]: any; }
