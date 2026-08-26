import type { languages } from 'monaco-editor';

type Monaco = typeof import('monaco-editor');

interface SnippetDef {
  label: string;
  body: string;
  detail: string;
}

interface LanguagePack {
  langs: string[];
  keywords?: string[];
  snippets?: SnippetDef[];
}

const JS_KEYWORDS = [
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case',
  'break', 'continue', 'class', 'extends', 'new', 'this', 'async', 'await', 'try', 'catch', 'finally',
  'throw', 'typeof', 'instanceof', 'import', 'export', 'default', 'from', 'null', 'undefined', 'true',
  'false', 'console', 'JSON', 'Promise', 'Math', 'Object', 'Array', 'String', 'Number', 'Boolean',
  'Map', 'Set', 'document', 'window'
];

const LUAU_KEYWORDS = [
  'local', 'function', 'end', 'if', 'then', 'else', 'elseif', 'for', 'in', 'do', 'while', 'repeat',
  'until', 'return', 'break', 'and', 'or', 'not', 'nil', 'true', 'false', 'print', 'pairs', 'ipairs',
  'tostring', 'tonumber', 'typeof', 'require', 'game', 'workspace', 'script', 'Instance', 'Vector3',
  'Vector2', 'CFrame', 'Color3', 'UDim2', 'Enum', 'task', 'wait', 'spawn', 'self', 'string', 'table',
  'math', 'os'
];

const PYTHON_KEYWORDS = [
  'def', 'return', 'class', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'is',
  'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'raise', 'lambda', 'None', 'True',
  'False', 'pass', 'break', 'continue', 'global', 'yield', 'print', 'len', 'range', 'str', 'int',
  'float', 'list', 'dict', 'set', 'tuple', 'self'
];

const CSS_KEYWORDS = [
  'display', 'flex', 'grid', 'position', 'absolute', 'relative', 'fixed', 'sticky', 'margin', 'padding',
  'border', 'border-radius', 'background', 'background-color', 'color', 'font-size', 'font-weight',
  'font-family', 'width', 'height', 'max-width', 'min-height', 'justify-content', 'align-items',
  'gap', 'flex-direction', 'transition', 'transform', 'opacity', 'overflow', 'z-index', 'box-shadow',
  'cursor', 'text-align', 'line-height', 'letter-spacing', 'animation', '@media', ':hover', '::before'
];

const HTML_KEYWORDS = [
  'div', 'span', 'section', 'header', 'footer', 'nav', 'main', 'article', 'aside', 'h1', 'h2', 'h3',
  'p', 'a', 'img', 'ul', 'ol', 'li', 'button', 'form', 'input', 'label', 'table', 'canvas', 'video',
  'audio', 'iframe', 'script', 'style', 'link', 'meta'
];

const JS_SNIPPETS: SnippetDef[] = [
  { label: 'fn', body: 'function ${1:name}(${2:params}) {\n\t${3:body}\n}', detail: 'function declaration' },
  { label: 'afn', body: 'const ${1:name} = (${2:params}) => {\n\t${3:body}\n};', detail: 'arrow function' },
  { label: 'aafn', body: 'const ${1:name} = async (${2:params}) => {\n\t${3:body}\n};', detail: 'async arrow function' },
  { label: 'log', body: 'console.log($1);', detail: 'console.log' },
  { label: 'cls', body: 'class ${1:Name} {\n\tconstructor(${2:params}) {\n\t\t$3\n\t}\n}', detail: 'class definition' },
  { label: 'fori', body: 'for (let ${1:i} = 0; ${1:i} < ${2:array}.length; ${1:i}++) {\n\t$3\n}', detail: 'for loop over array' },
  { label: 'forof', body: 'for (const ${1:item} of ${2:array}) {\n\t$3\n}', detail: 'for...of loop' },
  { label: 'foreach', body: '${1:array}.forEach((${2:item}) => {\n\t$3\n});', detail: 'forEach callback' },
  { label: 'map', body: '${1:array}.map((${2:item}) => $3);', detail: 'map transform' },
  { label: 'filter', body: '${1:array}.filter((${2:item}) => $3);', detail: 'filter items' },
  { label: 'ife', body: 'if (${1:condition}) {\n\t$2\n} else {\n\t$3\n}', detail: 'if / else block' },
  { label: 'tryc', body: 'try {\n\t$1\n} catch (${2:error}) {\n\tconsole.error(${2:error});\n}', detail: 'try / catch' },
  { label: 'imp', body: "import { ${2:name} } from '${1:module}';", detail: 'import members' },
  { label: 'expd', body: 'export default $1;', detail: 'export default' },
  { label: 'cmp', body: 'function ${1:Component}() {\n\treturn (\n\t\t<div>\n\t\t\t$2\n\t\t</div>\n\t);\n}\n\nexport default ${1:Component};', detail: 'React component' },
  { label: 'ustate', body: 'const [${1:value}, set${1/(.*)/${1:/capitalize}/}] = useState(${2:null});', detail: 'useState hook' },
  { label: 'ueffect', body: 'useEffect(() => {\n\t$2\n}, [${1:deps}]);', detail: 'useEffect hook' },
  { label: 'fetchj', body: 'const res = await fetch(${1:url});\nconst data = await res.json();', detail: 'fetch JSON' },
  { label: 'sto', body: 'setTimeout(() => {\n\t$2\n}, ${1:ms});', detail: 'setTimeout' },
  { label: 'siv', body: 'setInterval(() => {\n\t$2\n}, ${1:ms});', detail: 'setInterval' }
];

const LUAU_SNIPPETS: SnippetDef[] = [
  { label: 'func', body: 'function ${1:name}(${2:params})\n\t$3\nend', detail: 'function declaration' },
  { label: 'lfunc', body: 'local function ${1:name}(${2:params})\n\t$3\nend', detail: 'local function' },
  { label: 'loc', body: 'local ${1:name} = ${2:value}', detail: 'local variable' },
  { label: 'forr', body: 'for ${1:i} = ${2:1}, ${3:10} do\n\t$4\nend', detail: 'numeric for loop' },
  { label: 'forip', body: 'for ${1:index}, ${2:value} in ipairs(${3:table}) do\n\t$4\nend', detail: 'ipairs loop' },
  { label: 'forp', body: 'for ${1:key}, ${2:value} in pairs(${3:table}) do\n\t$4\nend', detail: 'pairs loop' },
  { label: 'whilel', body: 'while ${1:condition} do\n\t$2\nend', detail: 'while loop' },
  { label: 'ift', body: 'if ${1:condition} then\n\t$2\nend', detail: 'if block' },
  { label: 'ife', body: 'if ${1:condition} then\n\t$2\nelse\n\t$3\nend', detail: 'if / else block' },
  { label: 'svc', body: 'local ${1:Clients} = game:GetService("${1/(.*)/${1:/capitalize}/}")', detail: 'GetService binding' },
  { label: 'inst', body: 'local ${1:part} = Instance.new("${2:Part}")', detail: 'create instance' },
  { label: 'conn', body: '${1:event}:Connect(function(${2:params})\n\t$3\nend)', detail: 'event connection' },
  { label: 'tw', body: 'task.wait($1)', detail: 'task.wait' },
  { label: 'pr', body: 'print($1)', detail: 'print' },
  { label: 'modret', body: 'local ${1:Module} = {}\n\nfunction ${1:Module}.${2:fn}()\n\t$3\nend\n\nreturn ${1:Module}', detail: 'ModuleScript pattern' }
];

const PY_SNIPPETS: SnippetDef[] = [
  { label: 'def', body: 'def ${1:name}(${2:params}):\n\t$3', detail: 'function definition' },
  { label: 'class', body: 'class ${1:Name}:\n\tdef __init__(self, ${2:params}):\n\t\t$3', detail: 'class with init' },
  { label: 'form', body: 'for ${1:item} in ${2:items}:\n\t$3', detail: 'for loop' },
  { label: 'whiler', body: 'while ${1:condition}:\n\t$2', detail: 'while loop' },
  { label: 'withr', body: 'with open(${1:path}, "${2:r}") as ${3:f}:\n\t$4', detail: 'open file with context' },
  { label: 'trye', body: 'try:\n\t$1\nexcept ${2:Exception} as ${3:e}:\n\tprint(${3:e})', detail: 'try / except' },
  { label: 'ifm', body: 'if __name__ == "__main__":\n\t$1', detail: 'main guard' },
  { label: 'prf', body: 'print(f"$1")', detail: 'f-string print' }
];

const CSS_SNIPPETS: SnippetDef[] = [
  { label: 'flexcenter', body: 'display: flex;\nalign-items: center;\njustify-content: center;', detail: 'flex centering' },
  { label: 'flexbetween', body: 'display: flex;\njustify-content: space-between;\nalign-items: center;', detail: 'space-between row' },
  { label: 'gridauto', body: 'display: grid;\ngrid-template-columns: repeat(auto-fill, minmax(${1:220px}, 1fr));\ngap: ${2:16px};', detail: 'responsive grid' },
  { label: 'abscenter', body: 'position: absolute;\ntop: 50%;\nleft: 50%;\ntransform: translate(-50%, -50%);', detail: 'absolute centering' },
  { label: 'mediaq', body: '@media (max-width: ${1:768px}) {\n\t$2\n}', detail: 'media query' },
  { label: 'trans', body: 'transition: ${1:all} ${2:0.2s} ease;', detail: 'transition' }
];

const HTML_SNIPPETS: SnippetDef[] = [
  { label: '!html', body: '<!DOCTYPE html>\n<html lang="en">\n<head>\n\t<meta charset="UTF-8">\n\t<meta name="viewport" content="width=device-width, initial-scale=1.0">\n\t<title>${1:Document}</title>\n</head>\n<body>\n\t$2\n</body>\n</html>', detail: 'HTML5 boilerplate' },
  { label: 'divc', body: '<div class="${1:class}">\n\t$2\n</div>', detail: 'div with class' },
  { label: 'linkcss', body: '<link rel="stylesheet" href="${1:styles.css}">', detail: 'stylesheet link' },
  { label: 'scriptr', body: '<script src="${1:script.js}"></script>', detail: 'external script' },
  { label: 'imgr', body: '<img src="${1:src}" alt="${2:alt}">', detail: 'responsive image' },
  { label: 'ahref', body: '<a href="${1:#}">$2</a>', detail: 'anchor link' }
];

const PACKS: LanguagePack[] = [
  { langs: ['javascript', 'typescript'], keywords: JS_KEYWORDS, snippets: JS_SNIPPETS },
  { langs: ['luau', 'lua'], keywords: LUAU_KEYWORDS, snippets: LUAU_SNIPPETS },
  { langs: ['python'], keywords: PYTHON_KEYWORDS, snippets: PY_SNIPPETS },
  { langs: ['css', 'scss', 'less'], keywords: CSS_KEYWORDS, snippets: CSS_SNIPPETS },
  { langs: ['html'], keywords: HTML_KEYWORDS, snippets: HTML_SNIPPETS }
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function collectIdentifiers(value: string): Map<string, number> {
  const counts = new Map<string, number>();
  const re = /[A-Za-z_$][\w$]{2,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    counts.set(m[0], (counts.get(m[0]) || 0) + 1);
    if (re.lastIndex > value.length) break;
  }
  return counts;
}

function computeGhostItems(model: any, position: any): any[] {
  const linePrefix: string = model.getValueInRange({
    startLineNumber: position.lineNumber,
    startColumn: 1,
    endLineNumber: position.lineNumber,
    endColumn: position.column
  });

  const value: string = model.getValue();
  const offsetAtPos = model.getOffsetAt(position);
  const items: any[] = [];
  const seen = new Set<string>();
  const collapsedRange = {
    startLineNumber: position.lineNumber,
    startColumn: position.column,
    endLineNumber: position.lineNumber,
    endColumn: position.column
  };

  const pushItem = (continuation: string) => {
    const trimmed = continuation.replace(/\s+$/, '');
    if (trimmed.length === 0 || trimmed.length > 80 || seen.has(trimmed)) return false;
    if (!/[A-Za-z_$0-9"'(.[]/.test(trimmed)) return false;
    seen.add(trimmed);
    items.push({ insertText: trimmed, range: collapsedRange });
    return true;
  };

  const phraseMatch = linePrefix.match(/([A-Za-z_$][\w$]*(?:\s*[\w$.:'"()\[\]<>+-]{1,42}))$/);
  if (phraseMatch) {
    const phrase = phraseMatch[1].trimEnd();
    if (phrase.trim().length >= 5) {
      const re = new RegExp(escapeRe(phrase), 'g');
      let m: RegExpExecArray | null;
      let found = 0;
      while ((m = re.exec(value)) !== null && found < 2) {
        const start = m.index;
        if (Math.abs(start - (offsetAtPos - phrase.length)) < 1) continue;
        let end = value.indexOf('\n', start + phrase.length);
        if (end === -1) end = Math.min(start + phrase.length + 70, value.length);
        if (pushItem(value.slice(start + phrase.length, end))) found++;
      }
    }
  }

  const tokenMatch = linePrefix.match(/[A-Za-z_$][\w$]*$/);
  if (tokenMatch && tokenMatch[0].length >= 2) {
    const token = tokenMatch[0];
    const counts = collectIdentifiers(value);
    const candidates = [...counts.entries()]
      .filter(([w]) => w.startsWith(token) && w !== token)
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
    for (const [word] of candidates) {
      if (items.length >= 4) break;
      pushItem(word.slice(token.length));
    }
  }

  return items;
}

let registered = false;

export function registerCodeIntelligence(monaco: Monaco): void {
  if (registered) return;
  registered = true;

  for (const pack of PACKS) {
    for (const lang of pack.langs) {
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: ['.'],
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn
          };

          const suggestions: languages.CompletionItem[] = [];

          for (const snip of pack.snippets || []) {
            suggestions.push({
              label: snip.label,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText: snip.body,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail: snip.detail,
              sortText: `0_${snip.label}`,
              range
            });
          }

          for (const kw of pack.keywords || []) {
            suggestions.push({
              label: kw,
              kind: monaco.languages.CompletionItemKind.Keyword,
              insertText: kw,
              sortText: `1_${kw}`,
              range
            });
          }

          return { suggestions };
        }
      });
    }
  }

  monaco.languages.registerInlineCompletionsProvider('*', {
    provideInlineCompletions(model: any, position: any): any {
      return { items: computeGhostItems(model, position) };
    }
  } as any);
}
