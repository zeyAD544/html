export function registerLuauLanguage(monaco: any) {
  // Check if luau is already registered
  if (monaco.languages.getLanguages().some((lang: any) => lang.id === 'luau')) {
    return;
  }

  // Register language ID
  monaco.languages.register({
    id: 'luau',
    extensions: ['.luau', '.lua'],
    aliases: ['Luau', 'luau', 'Roblox Luau'],
    mimetypes: ['text/x-luau', 'text/x-lua'],
  });

  // Set Language Configuration (brackets, comments, auto-closing)
  monaco.languages.setLanguageConfiguration('luau', {
    comments: {
      lineComment: '--',
      blockComment: ['--[[', ']]'],
    },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"', notIn: ['string'] },
      { open: "'", close: "'", notIn: ['string', 'comment'] },
      { open: '`', close: '`', notIn: ['string'] },
    ],
    surroundingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
      { open: '`', close: '`' },
    ],
    folding: {
      markers: {
        start: new RegExp('^\\s*--#region\\b'),
        end: new RegExp('^\\s*--#endregion\\b'),
      },
    },
  });

  // Monarch Tokenizer for Luau Syntax Highlighting
  monaco.languages.setMonarchTokensProvider('luau', {
    defaultToken: '',
    tokenPostfix: '.luau',

    keywords: [
      'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for',
      'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat',
      'return', 'then', 'true', 'until', 'while', 'continue', 'export',
      'type', 'typeof'
    ],

    typeKeywords: [
      'any', 'boolean', 'buffer', 'nil', 'never', 'number', 'string',
      'thread', 'unknown', 'vector', 'Instance', 'RBXScriptConnection',
      'RBXScriptSignal', 'Vector3', 'Vector2', 'CFrame', 'Color3',
      'UDim', 'UDim2', 'Ray', 'Region3', 'BrickColor', 'TweenInfo',
      'NumberRange', 'NumberSequence', 'ColorSequence', 'Faces', 'Axes'
    ],

    robloxGlobals: [
      'game', 'workspace', 'script', 'shared', '_G', '_VERSION',
      'Enum', 'task', 'math', 'table', 'string', 'coroutine', 'utf8',
      'os', 'debug', 'Instance', 'Vector3', 'Vector2', 'CFrame', 'Color3',
      'UDim2', 'UDim', 'TweenInfo', 'RaycastParams', 'warn', 'print',
      'error', 'tick', 'time', 'typeof', 'require', 'pcall', 'xpcall',
      'setmetatable', 'getmetatable', 'rawget', 'rawset', 'rawequal',
      'select', 'tonumber', 'tostring', 'unpack', 'next', 'pairs', 'ipairs'
    ],

    operators: [
      '+', '-', '*', '/', '%', '^', '#', '==', '~=', '<=', '>=', '<', '>',
      '=', ';', ':', '::', ',', '.', '..', '...', '->'
    ],

    // Common regular expressions
    symbols: /[=><!~?:&|+\-*\/\^%#]+/,
    escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,2}|[0-9]{1,3})/,

    tokenizer: {
      root: [
        // Identifiers and keywords
        [/[a-zA-Z_]\w*/, {
          cases: {
            '@keywords': 'keyword',
            '@typeKeywords': 'type',
            '@robloxGlobals': 'variable.predefined',
            '@default': 'identifier'
          }
        }],

        // Whitespace
        { include: '@whitespace' },

        // Interpolated string (Luau backtick strings)
        [/`/, { token: 'string.quote', bracket: '@open', next: '@stringInterpolation' }],

        // Delimiters and operators
        [/[{}()\[\]]/, '@brackets'],
        [/@symbols/, {
          cases: {
            '@operators': 'operator',
            '@default': ''
          }
        }],

        // Numbers
        [/\d*\.\d+([eE][\-+]?\d+)?/, 'number.float'],
        [/0[xX][0-9a-fA-F]+/, 'number.hex'],
        [/0[bB][01]+/, 'number.binary'],
        [/\d+/, 'number'],

        // Strings
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/'([^'\\]|\\.)*$/, 'string.invalid'],
        [/"/, { token: 'string.quote', bracket: '@open', next: '@string_double' }],
        [/'/, { token: 'string.quote', bracket: '@open', next: '@string_single' }],
      ],

      whitespace: [
        [/[ \t\r\n]+/, 'white'],
        [/--\[([=]*)\[/, 'comment', '@comment_block.$1'],
        [/--.*$/, 'comment'],
      ],

      comment_block: [
        [/[^\]]+/, 'comment'],
        [/\]([=]*)\]/, {
          cases: {
            '$1==$S2': { token: 'comment', next: '@pop' },
            '@default': 'comment'
          }
        }],
        [/./, 'comment']
      ],

      string_double: [
        [/[^\\"]+/, 'string'],
        [/@escapes/, 'string.escape'],
        [/\\./, 'string.escape.invalid'],
        [/"/, { token: 'string.quote', bracket: '@close', next: '@pop' }]
      ],

      string_single: [
        [/[^\\']+/, 'string'],
        [/@escapes/, 'string.escape'],
        [/\\./, 'string.escape.invalid'],
        [/'/, { token: 'string.quote', bracket: '@close', next: '@pop' }]
      ],

      stringInterpolation: [
        [/[^\\`{]+/, 'string'],
        [/@escapes/, 'string.escape'],
        [/\\./, 'string.escape.invalid'],
        [/\{/, { token: 'delimiter.bracket', next: '@root' }],
        [/`/, { token: 'string.quote', bracket: '@close', next: '@pop' }]
      ]
    }
  });

  // Autocompletion provider for Roblox Luau APIs
  monaco.languages.registerCompletionItemProvider('luau', {
    provideCompletionItems: (model: any, position: any) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn
      };

      const suggestions = [
        // Roblox Globals
        { label: 'game', kind: monaco.languages.CompletionItemKind.Variable, insertText: 'game', detail: 'Roblox DataModel Root', range },
        { label: 'workspace', kind: monaco.languages.CompletionItemKind.Variable, insertText: 'workspace', detail: 'Roblox Workspace Service', range },
        { label: 'script', kind: monaco.languages.CompletionItemKind.Variable, insertText: 'script', detail: 'Current Script Instance', range },
        { label: 'task.wait', kind: monaco.languages.CompletionItemKind.Function, insertText: 'task.wait(${1:seconds})', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'task.wait(n) -> yields thread', range },
        { label: 'task.spawn', kind: monaco.languages.CompletionItemKind.Function, insertText: 'task.spawn(${1:function()})\n\t$0\nend)', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'task.spawn(fn) -> creates green thread', range },
        { label: 'task.delay', kind: monaco.languages.CompletionItemKind.Function, insertText: 'task.delay(${1:duration}, ${2:function()})\n\t$0\nend)', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'task.delay(time, fn)', range },
        
        // Constructors
        { label: 'Instance.new', kind: monaco.languages.CompletionItemKind.Constructor, insertText: 'Instance.new("${1:Part}", ${2:workspace})', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'Instance.new(className, parent)', range },
        { label: 'Vector3.new', kind: monaco.languages.CompletionItemKind.Constructor, insertText: 'Vector3.new(${1:0}, ${2:0}, ${3:0})', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'Vector3.new(x, y, z)', range },
        { label: 'CFrame.new', kind: monaco.languages.CompletionItemKind.Constructor, insertText: 'CFrame.new(${1:0}, ${2:0}, ${3:0})', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'CFrame.new(pos)', range },
        { label: 'Color3.fromRGB', kind: monaco.languages.CompletionItemKind.Constructor, insertText: 'Color3.fromRGB(${1:255}, ${2:255}, ${3:255})', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'Color3.fromRGB(r, g, b)', range },
        { label: 'UDim2.new', kind: monaco.languages.CompletionItemKind.Constructor, insertText: 'UDim2.new(${1:0}, ${2:0}, ${3:0}, ${4:0})', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'UDim2.new(scaleX, offsetX, scaleY, offsetY)', range },

        // Common Roblox Services
        { label: 'Players', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("Players")', detail: 'Players Service', range },
        { label: 'ReplicatedStorage', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("ReplicatedStorage")', detail: 'ReplicatedStorage Service', range },
        { label: 'ServerStorage', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("ServerStorage")', detail: 'ServerStorage Service', range },
        { label: 'ServerScriptService', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("ServerScriptService")', detail: 'ServerScriptService', range },
        { label: 'TweenService', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("TweenService")', detail: 'TweenService', range },
        { label: 'UserInputService', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("UserInputService")', detail: 'UserInputService', range },
        { label: 'RunService', kind: monaco.languages.CompletionItemKind.Class, insertText: 'game:GetService("RunService")', detail: 'RunService', range },

        // Luau Keywords and types
        { label: 'export type', kind: monaco.languages.CompletionItemKind.Keyword, insertText: 'export type ${1:TypeName} = {\n\t$0\n}', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'Luau Exported Type Definition', range },
        { label: 'function', kind: monaco.languages.CompletionItemKind.Snippet, insertText: 'local function ${1:name}(${2:args})\n\t$0\nend', insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, detail: 'local function snippet', range },
      ];

      return { suggestions };
    }
  });
}
