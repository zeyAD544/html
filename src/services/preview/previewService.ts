import { FileItem } from '../../types/ide';

/**
 * Builds a self-contained HTML document for the Preview tab: takes the
 * project's HTML file and inlines local <link rel="stylesheet"> and
 * <script src> references from the virtual file system, so everything
 * renders inside a sandboxed iframe with no server.
 */

function findFileByPath(files: FileItem[], path: string): FileItem | null {
  for (const f of files) {
    if (!f.isFolder && f.path === path) return f;
    if (f.isFolder && f.children) {
      const found = findFileByPath(f.children, path);
      if (found) return found;
    }
  }
  return null;
}

/** Resolve a relative reference against the HTML file's folder. */
function resolvePath(htmlPath: string, ref: string): string {
  const clean = ref.split('?')[0].split('#')[0];
  if (/^[a-z]+:\/\//i.test(clean) || clean.startsWith('data:')) return clean;
  if (clean.startsWith('/')) return clean.slice(1);

  const parts = htmlPath.split('/');
  parts.pop(); // drop the html file name
  for (const seg of clean.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

function findHtmlFiles(files: FileItem[]): FileItem[] {
  const out: FileItem[] = [];
  const walk = (list: FileItem[]) => {
    for (const item of list) {
      if (item.isFolder) walk(item.children || []);
      else if (item.path.toLowerCase().endsWith('.html') || item.path.toLowerCase().endsWith('.htm')) out.push(item);
    }
  };
  walk(files);
  return out;
}

export const PreviewService = {
  /** All HTML files in the project (for the file picker). */
  htmlFiles(files: FileItem[]): FileItem[] {
    return findHtmlFiles(files);
  },

  /** Pick the entry HTML: index.html at the shallowest depth, else first. */
  entryFile(files: FileItem[]): FileItem | null {
    const htmls = findHtmlFiles(files);
    if (htmls.length === 0) return null;
    const index = htmls.find(f => f.path.toLowerCase().endsWith('/index.html') || f.path.toLowerCase() === 'index.html');
    return index || htmls.sort((a, b) => a.path.split('/').length - b.path.split('/').length)[0];
  },

  /**
   * Build the full srcdoc for an HTML file: local stylesheets and scripts
   * are inlined; remote URLs are left untouched.
   */
  buildDoc(files: FileItem[], htmlPath: string): string {
    const entry = findFileByPath(files, htmlPath);
    if (!entry) {
      return `<!doctype html><body style="font-family:monospace;color:#888;background:#0a0b10;padding:24px">File not found: ${htmlPath}</body>`;
    }

    let doc = entry.content || '';

    // Inline <link rel="stylesheet" href="local.css">
    doc = doc.replace(/<link\b[^>]*>/gi, (tag) => {
      if (!/stylesheet/i.test(tag)) return tag;
      const m = tag.match(/href=["']([^"']+)["']/i);
      if (!m) return tag;
      const resolved = resolvePath(htmlPath, m[1]);
      if (/^[a-z]+:\/\//i.test(resolved) || resolved.startsWith('data:')) return tag;
      const asset = findFileByPath(files, resolved);
      return asset && !asset.isFolder
        ? `<style>\n${asset.content}\n</style>`
        : tag;
    });

    // Inline <script src="local.js"></script>
    doc = doc.replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src: string) => {
      const resolved = resolvePath(htmlPath, src);
      if (/^[a-z]+:\/\//i.test(resolved) || resolved.startsWith('data:')) return tag;
      const asset = findFileByPath(files, resolved);
      return asset && !asset.isFolder
        ? `<script>\n${asset.content}\n<\/script>`
        : tag;
    });

    // Base tag so relative anchors don't navigate the iframe weirdly.
    return doc;
  },
};
