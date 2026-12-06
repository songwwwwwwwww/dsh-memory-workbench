/**
 * 启动诊断：把「client 半边是否进了 boot 图」写到磁盘，供外部核对。
 *
 * 为什么需要它：装完插件后如果 UI 没变化，光看界面分不清
 * 是「client 根本没加载」还是「加载了但入口藏得深」。
 * 这里在 Host 激活时抓一次事实，写 $DSH_HOME/kb/diag.json：
 *   - manifest 的 dsh.client 原样；
 *   - exports["./client"] 解析出的文件是否存在；
 *   - loader 里我们的 entry；
 *   - clientModules 服务在不在、它自己暴露了哪些键。
 * 不含任何密钥。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dshHome } from './store.js';
function keysOf(value) {
    if (value === null || typeof value !== 'object')
        return [];
    try {
        return Object.keys(value);
    }
    catch {
        return [];
    }
}
function safe(fn, fallback) {
    try {
        return fn();
    }
    catch {
        return fallback;
    }
}
function clientExportOf(exportsField) {
    const value = exportsField?.['./client'];
    if (typeof value === 'string')
        return value;
    if (value && typeof value === 'object') {
        if (typeof value.default === 'string')
            return value.default;
        if (typeof value.types !== 'string') {
            const first = Object.values(value).find((item) => typeof item === 'string');
            if (typeof first === 'string')
                return first;
        }
    }
    return undefined;
}
export async function writeDiag(ctx, extra = {}) {
    try {
        const libDir = path.dirname(fileURLToPath(import.meta.url));
        const packageRoot = path.resolve(libDir, '..');
        const manifest = JSON.parse(await readFile(path.join(packageRoot, 'package.json'), 'utf8'));
        const clientExport = clientExportOf(manifest?.exports);
        const clientFile = clientExport ? path.resolve(packageRoot, clientExport.replace(/^\.\//, '')) : undefined;
        const clientExists = clientFile === undefined
            ? false
            : await readFile(clientFile, 'utf8').then(() => true, () => false);
        const entries = safe(() => [...(ctx.loader?.entries?.() ?? [])], []);
        const ourEntries = entries
            .map((entry) => {
            const name = safe(() => entry?.options?.name ?? entry?.name ?? entry?.meta?.name, undefined);
            if (typeof name !== 'string' || !name.includes('dsh-memory-workbench'))
                return undefined;
            return { name, keys: keysOf(entry), hasFiber: Boolean(entry?.fiber) };
        })
            .filter(Boolean);
        // 注意：client 半边的注册不走 ctx.get('clientModules')，从插件作用域探测不到；
        // 这里只记录「探测不到」这个事实，别让读者误以为 client 没加载。
        const payload = {
            at: new Date().toISOString(),
            node: process.version,
            dshHome: dshHome(),
            packageRoot,
            manifest: {
                name: manifest?.name,
                version: manifest?.version,
                client: manifest?.dsh?.client ?? null,
                clientExport: clientExport ?? null,
            },
            clientFile: { path: clientFile ?? null, exists: clientExists },
            loaderEntryCount: entries.length,
            ourLoaderEntries: ourEntries,
            clientModulesProbe: {
                availableFromPlugin: false,
                note: 'client 半边由 dsh-client-modules 在 Host 层装配，插件作用域取不到；面板可用与否以界面为准',
            },
            ...extra,
        };
        const file = path.join(dshHome(), 'kb', 'diag.json');
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    }
    catch (error) {
        try {
            const file = path.join(dshHome(), 'kb', 'diag.json');
            await mkdir(path.dirname(file), { recursive: true });
            await writeFile(file, `${JSON.stringify({
                at: new Date().toISOString(),
                error: error instanceof Error ? error.message : String(error),
            }, null, 2)}\n`, 'utf8');
        }
        catch {
            // 诊断写不出来就算了，绝不能影响插件激活
        }
    }
}
//# sourceMappingURL=diag.js.map