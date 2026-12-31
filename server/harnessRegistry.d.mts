export interface HarnessCatalogEntry {
  id: 'antigravity' | 'codex' | 'claude';
  name: string;
  cliName: string;
  provider: string;
  description: string;
  installCommandWin: string;
  installCommandUnix: string;
  docsUrl: string;
  defaultModel: string;
  supportsEffort: boolean;
  models: Array<{ id: string; label: string; tier?: string }>;
}

export declare const HARNESS_IDS: Array<'antigravity' | 'codex' | 'claude'>;
export declare const HARNESS_CATALOG: Record<'antigravity' | 'codex' | 'claude', HarnessCatalogEntry>;
export declare function isValidHarnessId(id: unknown): id is 'antigravity' | 'codex' | 'claude';
export declare function isValidModelId(model: unknown): model is string;
export declare function isValidEffort(effort: unknown): effort is 'low' | 'medium' | 'high';
