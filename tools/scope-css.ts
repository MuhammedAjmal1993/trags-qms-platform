// Keeps the two style sheets of the platform apart now that dashboards and registers share one page.
//  - public/qms/style.css (dashboards and landing) applies only inside .qdash
//  - everything in src/*.css applies everywhere except inside .qdash
// Uses the CSS @scope rule. Keyframes cannot live in @scope, so they are lifted out; the dashboard ones get a prefix.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

function lift(css: string) {
  let out = '', lifted = '';
  const re = /@(?:-webkit-)?(?:keyframes|font-face)[^{]*\{|@import[^;]+;/g;
  let i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    out += css.slice(i, m.index);
    let j = re.lastIndex;
    if (!m[0].startsWith('@import')) { let d = 1; while (d && j < css.length) { const c = css[j++]; if (c === '{') d++; else if (c === '}') d--; } }
    lifted += css.slice(m.index, j) + '\n';
    i = j; re.lastIndex = j;
  }
  return { body: out + css.slice(i), lifted };
}

// Inside @scope the root itself is only reached by :scope (html and :root no longer match it).
const toScope = (css: string, body: boolean) => css.replace(body ? /(^|[},;{])(\s*)(?::root|html|body)(?=[\s,{])/g : /(^|[},;{])(\s*)(?::root|html)(?=[\s,{:.\[])/g, '$1$2:scope');

export function dashCss(file: string): string {
  let css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, k] of [...css.matchAll(/@keyframes\s+([\w-]+)/g)]) {
    css = css.replace(new RegExp(`@keyframes\\s+${k}\\b`, 'g'), `@keyframes qd-${k}`)
      .replace(/animation(-name)?:[^;}]+/g, (d) => d.replace(new RegExp(`(^|[\\s,:])${k}(?=[\\s,;}]|$)`, 'g'), `$1qd-${k}`));
  }
  const { body, lifted } = lift(css);
  const scoped = toScope(body, true);
  return `${lifted}\n@scope (.qdash) {\n${scoped}\n}\n`;
}

const DASH = 'virtual:qdash.css';
export function scopeCss(): Plugin {
  const file = resolve('public/qms/style.css');
  return {
    name: 'trags-scope-css', enforce: 'pre',
    resolveId(id) { return id === DASH ? '\0' + DASH : null; },
    load(id) { if (id !== '\0' + DASH) return null; this.addWatchFile(file); return dashCss(file); },
    transform(code, id) {
      const p = id.split('?')[0].replace(/\\/g, '/');
      if (!/\/src\/[^/]+\.css$/.test(p) || p.endsWith('/motion.css')) return null;
      const { body, lifted } = lift(code.replace(/\/\*[\s\S]*?\*\//g, ''));
      return { code: `${lifted}\n@scope (:root) to (.qdash) {\n${toScope(body, false)}\n}\n`, map: null };
    },
  };
}
