import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as cheerio from 'cheerio';
import postcss from 'postcss';
import parseValue from 'postcss-value-parser';
import { lookup } from 'mime-types';

export function bundleReport(filename: string): string {
    const report = fs.realpathSync(filename);
    const root = path.dirname(report);
    const $ = cheerio.load(fs.readFileSync(report, 'utf8'));
    const base = new URL($('base[href]').first().attr('href') || '', pathToFileURL(report));
    const loading = new Set<string>();
    const cache = new Map<string, string>();

    function embed(ref: string, from: URL, stylesheet: boolean): string {
        if (!ref || /^(?:[#/]|[a-z][a-z0-9+.-]*:)/i.test(ref)) return ref;
        const url = new URL(ref, from);
        if (url.protocol !== 'file:') return url.href;
        const file = fs.realpathSync(fileURLToPath(url));
        const relative = path.relative(root, file);
        if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
            throw new Error('Report asset outside the report directory: ' + ref);
        }
        const key = (stylesheet ? 'css:' : 'asset:') + url.href;
        if (loading.has(key)) throw new Error('Circular CSS import: ' + ref);
        if (!cache.has(key)) {
            loading.add(key);
            const bytes = stylesheet ? Buffer.from(bundleCSS(fs.readFileSync(file, 'utf8'), url)) : fs.readFileSync(file);
            const mime = stylesheet ? 'text/css' : lookup(file) || 'application/octet-stream';
            cache.set(key, 'data:' + mime + ';base64,' + bytes.toString('base64') + url.hash);
            loading.delete(key);
        }
        return cache.get(key)!;
    }

    function rewrite(value: string, from: URL, isImport = false): string {
        const parsed = parseValue(value);
        const first = parsed.nodes.find(n => n.type !== 'space' && n.type !== 'comment');
        parsed.walk(node => {
            if (node.type === 'function' && node.value.toLowerCase() === 'url') {
                const arg = node.nodes.find(n => n.type === 'word' || n.type === 'string');
                if (arg) arg.value = embed(arg.value, from, isImport && node === first);
                return false;
            }
            if (isImport && node === first && node.type === 'string') node.value = embed(node.value, from, true);
        });
        return parsed.toString();
    }

    function bundleCSS(css: string, from: URL): string {
        const sheet = postcss.parse(css);
        sheet.walkDecls(d => { d.value = rewrite(d.value, from); });
        sheet.walkAtRules('import', r => { r.params = rewrite(r.params, from, true); });
        return sheet.toString();
    }

    $('link[href]').each((_, el) => {
        const link = $(el);
        if ((link.attr('rel') || '').toLowerCase().split(/\s+/).includes('stylesheet')) {
            link.attr('href', embed(link.attr('href')!, base, true));
        }
    });
    $('style').each((_, el) => { $(el).text(bundleCSS($(el).text(), base)); });
    $('[style]').each((_, el) => { $(el).attr('style', rewrite($(el).attr('style')!, base)); });
    return $.html();
}
