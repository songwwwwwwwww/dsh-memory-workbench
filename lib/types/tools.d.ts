import type { KbConfig } from './config.js';
export interface ToolDeps {
    ctx: any;
    getConfig: () => KbConfig;
    pendingJobs?: () => number;
}
export declare function registerTools(deps: ToolDeps): void;
