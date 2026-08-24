export const EXTENSION_TO_LANGUAGE: Record<string, string> = {
  // TypeScript & JavaScript
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  
  // Web formats
  html: 'html',
  htm: 'html',
  xhtml: 'html',
  css: 'css',
  scss: 'scss',
  sass: 'scss',
  less: 'less',
  svg: 'xml',
  xml: 'xml',
  
  // Data formats
  json: 'json',
  json5: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  env: 'ini',
  
  // Documentation
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  txt: 'plaintext',
  
  // Systems & Compiled Languages
  py: 'python',
  pyw: 'python',
  rs: 'rust',
  go: 'go',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  hpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  cs: 'csharp',
  java: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  dart: 'dart',
  zig: 'zig',
  
  // Scripting & Backend
  php: 'php',
  rb: 'ruby',
  erb: 'ruby',
  pl: 'perl',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  ps1: 'powershell',
  bat: 'bat',
  cmd: 'bat',
  luau: 'luau',
  lua: 'luau',
  rbxm: 'luau',
  rbxmx: 'luau',
  r: 'r',
  
  // Database & DevOps
  sql: 'sql',
  prisma: 'graphql',
  graphql: 'graphql',
  gql: 'graphql',
  dockerfile: 'dockerfile',
  dockerignore: 'ignore',
  gitignore: 'ignore',
  makefile: 'makefile',
  proto: 'protobuf',
  sol: 'solidity',
};

export function getLanguageFromPath(filePath: string): string {
  if (!filePath) return 'plaintext';
  
  const filename = filePath.split('/').pop()?.toLowerCase() || '';
  
  if (filename === 'dockerfile') return 'dockerfile';
  if (filename === 'makefile') return 'makefile';
  if (filename === '.gitignore' || filename === '.dockerignore') return 'ignore';
  if (filename.startsWith('.env')) return 'ini';
  
  const ext = filename.split('.').pop() || '';
  return EXTENSION_TO_LANGUAGE[ext] || 'plaintext';
}
