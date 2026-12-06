import type { KbConfig } from './config.js';
export interface PanelApiDeps {
    ctx: any;
    getConfig: () => KbConfig;
    /** 把持久化补丁合并进活配置（热生效，不重启） */
    applyConfig: (patch: Partial<KbConfig>) => void;
}
export declare function registerPanelApi(deps: PanelApiDeps): () => void;
export declare const PANEL_API_PREFIX = "/@songwwwwwwwww/dsh-memory-workbench/api";
