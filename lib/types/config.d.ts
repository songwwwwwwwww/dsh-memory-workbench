/**
 * 插件配置。所有字段都有默认值或可留空，顺序即设置表单的展示顺序。
 *
 * 两条硬规则：
 * 1. 密钥永远不写在配置里 —— 只写**环境变量名**，值由 ctx.credentials 解析；
 * 2. 个人路径（库根目录）不写进 bundle 默认值 —— 首次运行用 kb_library setup 落到运行时设置。
 */
import z from '@deepseek-ai/schemastery';
export declare const Config: z<any>;
export type KbConfig = ReturnType<typeof Config>;
