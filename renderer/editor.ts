// Monaco behind a small global used by the shared Web/app.js. Everything is
// bundled locally by Vite: no CDN, no eval, classic same-origin workers.
// The Simplified Chinese strings must be installed before any editor module runs.
import 'monaco-editor/nls/lang/zh-cn.js';
import * as monaco from 'monaco-editor/editor/editor.api.js';

// Editor features. Listed one by one so the bundle carries what a light
// viewer/editor needs (find/replace, multi-cursor, folding, diff…) and leaves
// out IDE features that need a language server (rename, references, code lens,
// inlay hints, inline completions, command palette…).
import 'monaco-editor/editor/browser/coreCommands.js';
import 'monaco-editor/editor/browser/widget/codeEditor/codeEditorWidget.js';
import 'monaco-editor/editor/browser/widget/diffEditor/diffEditor.contribution.js';
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js';
import 'monaco-editor/editor/contrib/caretOperations/browser/caretOperations.js';
import 'monaco-editor/editor/contrib/clipboard/browser/clipboard.js';
import 'monaco-editor/editor/contrib/comment/browser/comment.js';
import 'monaco-editor/editor/contrib/contextmenu/browser/contextmenu.js';
import 'monaco-editor/editor/contrib/cursorUndo/browser/cursorUndo.js';
import 'monaco-editor/editor/contrib/find/browser/findController.js';
import 'monaco-editor/editor/contrib/folding/browser/folding.js';
import 'monaco-editor/editor/contrib/format/browser/formatActions.js';
import 'monaco-editor/editor/contrib/gotoError/browser/gotoError.js';
import 'monaco-editor/editor/contrib/hover/browser/hoverContribution.js';
import 'monaco-editor/editor/contrib/indentation/browser/indentation.js';
import 'monaco-editor/editor/contrib/lineSelection/browser/lineSelection.js';
import 'monaco-editor/editor/contrib/linesOperations/browser/linesOperations.js';
import 'monaco-editor/editor/contrib/longLinesHelper/browser/longLinesHelper.js';
import 'monaco-editor/editor/contrib/multicursor/browser/multicursor.js';
import 'monaco-editor/editor/contrib/readOnlyMessage/browser/contribution.js';
import 'monaco-editor/editor/contrib/smartSelect/browser/smartSelect.js';
import 'monaco-editor/editor/contrib/snippet/browser/snippetController2.js';
import 'monaco-editor/editor/contrib/suggest/browser/suggestController.js';
import 'monaco-editor/editor/contrib/tokenization/browser/tokenization.js';
import 'monaco-editor/editor/contrib/unicodeHighlighter/browser/unicodeHighlighter.js';
import 'monaco-editor/editor/contrib/wordHighlighter/browser/wordHighlighter.js';
import 'monaco-editor/editor/contrib/wordOperations/browser/wordOperations.js';
import 'monaco-editor/editor/contrib/diffEditorBreadcrumbs/browser/contribution.js';
import 'monaco-editor/editor/common/standaloneStrings.js';
import 'monaco-editor/editor/standalone/browser/quickAccess/standaloneGotoLineQuickAccess.js';
// Style sheets are outside the package's export map, hence the file paths.
import '../node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.css';
import '../node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon-modifiers.css';

import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js';

// Every grammar Monaco ships (about 80 languages). Each is registered by
// extension and file name and loads as its own small chunk on first use.
import.meta.glob('../node_modules/monaco-editor/esm/vs/languages/definitions/*/register.js', { eager: true });

// Built-in language services that work on a single file without a project:
// JSON (also its only source of highlighting) and TypeScript/JavaScript, which
// provides semantic tokens. CSS and HTML services (1.9 MB of workers) are left
// out; those languages keep grammar colouring. No language server is bundled.
import 'monaco-editor/languages/features/json/register.js';
import { getJavaScriptWorker, getTypeScriptWorker, javascriptDefaults, typescriptDefaults,
  JsxEmit, ScriptTarget } from 'monaco-editor/languages/features/typescript/register.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import TsWorker from './ts.worker?worker';

import { Marked } from 'marked';
import DOMPurify from 'dompurify';

type Mark = number;
export interface EditorDocument {
  onchange?: ()=>void;
  text(): string;
  dirty(): boolean;
  mark(): Mark;
  saved(mark?: Mark): void;
  touch(): void;
  load(text: string): void;
  info(): { line: number; column: number; lines: number; eol: 'LF' | 'CRLF'; language: string };
  /** Counts every change, undo included. Tells a token source whether its copy of the text is current. */
  version(): number;
  /** Tokens for this document come from `source` (a language server behind IPC). Null detaches it. */
  serve(source: TokenSource | null): void;
  /** Ask the token source again, e.g. after the server finished indexing. */
  refresh(): void;
  /** Hover and go to definition for this document, each only when the server offers it. Null detaches them. */
  assist(assist: Assist | null): void;
  /** Diagnostics from the language server, replacing the ones before. Positions count from zero in UTF-16 units, as in LSP. */
  problems(items: Problem[]): void;
  /** Markers on this document from every source, the built-in JSON and TypeScript checks included. */
  counts(): { errors: number; warnings: number; infos: number; hints: number };
  dispose(): void;
}
/** Semantic tokens in the LSP wire format with the server's own legend, or null when there are none. */
export type TokenSource = ()=>Promise<{ types: string[]; modifiers: string[]; data: number[] } | null>;
type Span = { line: number; character: number; endLine: number; endCharacter: number };
export type Problem = Span & { severity: number; message: string; source: string; code: string; tags: number[] };
export type HoverPart = { kind: 'markdown' | 'plaintext' | 'code'; value: string; language?: string };
export interface Assist {
  hover?(line: number, character: number): Promise<{ parts: HoverPart[]; range: Span | null } | null>;
  /** Finds the definition and goes there; opening another file is the caller's business. */
  define?(line: number, character: number): void;
}
export interface AgentTermEditor {
  oncursor?: ()=>void;
  /** The user asked to add the shown file to a chat: the selected lines (1-based), or 0, 0 for the whole file. */
  onmention?: (from: number, to: number)=>void;
  create(path: string, text: string): EditorDocument;
  show(host: HTMLElement, doc: EditorDocument, line?: number, column?: number): void;
  /** Moves the cursor of the document on screen. */
  reveal(line: number, column: number): void;
  compare(host: HTMLElement, doc: EditorDocument, original: string): void;
  preview(host: HTMLElement, kind: 'markdown' | 'svg', text: string): void;
  focus(): void;
  hasFocus(): boolean;
  run(action: 'find' | 'replace' | 'undo' | 'redo' | 'selectAll' | 'gotoLine' | 'nextProblem'): void;
  colorize(text: string, path: string): Promise<string[]>;
  /** Colours from a plugin theme, or null for the built-in look. Values that are not hex colours are ignored. */
  theme(theme: PluginTheme | null): void;
  /** Languages that plugin language servers serve. */
  serveLanguages(languages: string[]): void;
}
export type PluginTheme = { appearance?: string; colors?: Record<string,string>; terminal?: Record<string,unknown>; editor?: Record<string,string> };
declare global {
  interface Window {
    agentTermEditor?: AgentTermEditor; MonacoEnvironment?: monaco.Environment;
    /** What app.js last chose, so an editor that loads later starts with it. */
    agentTermPluginState?: { theme: PluginTheme | null; languages: string[] };
  }
}

window.MonacoEnvironment = {
  getWorker(_id, label) {
    if (label === 'json') return new JsonWorker();
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    return new EditorWorker();
  }
};

// Two common formats Monaco has no grammar for.
monaco.languages.register({ id: 'toml', extensions: ['.toml'], filenames: ['Cargo.lock','Pipfile','poetry.lock','uv.lock'], aliases: ['TOML'] });
monaco.languages.setLanguageConfiguration('toml', { comments: { lineComment: '#' },
  brackets: [['[',']'],['{','}']], autoClosingPairs: [{open:'[',close:']'},{open:'{',close:'}'},{open:'"',close:'"'},{open:"'",close:"'"}] });
monaco.languages.setMonarchTokensProvider('toml', {
  tokenizer: {
    root: [
      [/#.*$/, 'comment'],
      [/^\s*\[\[?[^\]#]*\]\]?/, 'type'],
      [/^\s*(?:[\w-]+|"[^"]*"|'[^']*')(?:\s*\.\s*(?:[\w-]+|"[^"]*"|'[^']*'))*(?=\s*=)/, 'attribute.name'],
      { include: '@value' }
    ],
    value: [
      [/#.*$/, 'comment'],
      [/"""/, 'string', '@basicBlock'], [/'''/, 'string', '@literalBlock'],
      [/"(?:[^"\\]|\\.)*"/, 'string'], [/'[^']*'/, 'string'],
      [/\b(?:true|false)\b/, 'keyword'],
      [/\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?)?/, 'number'],
      [/[+-]?(?:0x[\da-fA-F_]+|0o[0-7_]+|0b[01_]+|inf|nan|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)/, 'number'],
      [/[\w-]+(?=\s*=)/, 'attribute.name'],
      [/[=,.{}\[\]]/, 'delimiter']
    ],
    basicBlock: [[/"""/, 'string', '@pop'], [/\\./, 'string.escape'], [/[^"\\]+|"/, 'string']],
    literalBlock: [[/'''/, 'string', '@pop'], [/[^']+|'/, 'string']]
  }
});
monaco.languages.register({ id: 'makefile', extensions: ['.mk','.mak'], filenames: ['Makefile','makefile','GNUmakefile'], aliases: ['Makefile'] });
monaco.languages.setLanguageConfiguration('makefile', { comments: { lineComment: '#' }, brackets: [['(',')'],['{','}']] });
monaco.languages.setMonarchTokensProvider('makefile', {
  tokenizer: {
    root: [
      [/#.*$/, 'comment'],
      [/^\s*-?(?:include|sinclude|ifeq|ifneq|ifdef|ifndef|else|endif|define|endef|export|unexport|override|vpath|undefine)\b/, 'keyword'],
      [/^\.[A-Z_]+(?=\s*:)/, 'keyword'],
      [/^[\w.-]+(?=\s*(?:[:+?!]?=|::=))/, 'attribute.name'],
      [/^[^\s:#=$][^:#=]*(?=:(?!=))/, 'type'],
      [/\$[@<^?*%+|]|\$\$/, 'number'],
      [/\$[({]/, { token: 'number', next: '@reference' }],
      [/"(?:[^"\\]|\\.)*"/, 'string'], [/'[^']*'/, 'string'],
      [/[:+?!]?=|::?/, 'delimiter']
    ],
    reference: [[/\$[({]/, { token: 'number', next: '@push' }], [/[)}]/, { token: 'number', next: '@pop' }], [/[^$(){}]+|\$/, 'number']]
  }
});

// Extra extensions and well-known file names for the bundled grammars.
for (const [id, extensions, filenames] of [
  ['ini', ['.cfg','.conf','.editorconfig','.npmrc','.gitmodules'], ['.gitconfig']],
  ['shell', ['.zsh','.fish','.command','.env','.ksh'], ['.zshrc','.zshenv','.zprofile','.bashrc','.bash_profile','.profile',
    '.gitignore','.dockerignore','.npmignore','.gitattributes','.env']],
  ['json', ['.jsonc','.json5','.webmanifest','.map','.code-workspace'], ['.prettierrc','.eslintrc','.babelrc','composer.lock']],
  ['xml', ['.plist','.svg','.xib','.storyboard','.entitlements','.xcscheme'], []],
  ['yaml', [], ['.clang-format','.clang-tidy']],
  ['dockerfile', ['.dockerfile'], ['Containerfile']],
  ['ruby', ['.podspec'], ['Podfile','Fastfile','Gemfile','Rakefile','Brewfile']],
  ['python', ['.pyi'], ['SConstruct']],
  ['cpp', [], ['CMakeLists.txt']],
  ['markdown', [], ['README','CHANGELOG','LICENSE','NOTICE']]
] as [string, string[], string[]][]) monaco.languages.register({ id, extensions, filenames });

// TypeScript/JavaScript run in single-file mode: imports cannot be resolved,
// so type errors would be noise. Keep syntax errors, hovers and completions.
for (const defaults of [typescriptDefaults, javascriptDefaults]) {
  defaults.setCompilerOptions({ allowNonTsExtensions: true, allowJs: true, target: ScriptTarget.ESNext, jsx: JsxEmit.Preserve });
  defaults.setDiagnosticsOptions({ noSemanticValidation: true, noSuggestionDiagnostics: true, noSyntaxValidation: false });
  defaults.setModeConfiguration({ completionItems: true, hovers: true, documentHighlights: true, diagnostics: true,
    documentRangeFormattingEdits: true, documentSymbols: false, definitions: false, references: false, rename: false,
    signatureHelp: false, onTypeFormattingEdits: false, codeActions: false, inlayHints: false });
}

// Semantic tokens for TypeScript and JavaScript (TSX/JSX included) from the
// compiler's classifier. Other languages would register their own provider
// here, typically backed by a language server.
const tokenTypes = ['class','enum','interface','namespace','typeParameter','type','parameter','variable',
  'enumMember','property','function','method'];
// "readonly" leads so that theme rules such as "variable.readonly" match by prefix.
const tokenModifiers = ['readonly','static','async','declaration','defaultLibrary','local'];
const semanticLimit = 1024 * 1024;
const semantics: monaco.languages.DocumentSemanticTokensProvider = {
  getLegend: ()=>({ tokenTypes, tokenModifiers }),
  async provideDocumentSemanticTokens(model) {
    const length = model.getValueLength();
    if (length > semanticLimit || model.isDisposed()) return null;
    // The language mode loads lazily; until then the worker getter rejects.
    const getter = model.getLanguageId() === 'javascript' ? getJavaScriptWorker : getTypeScriptWorker;
    let connect: Awaited<ReturnType<typeof getter>> | undefined;
    for (let attempt = 0; !connect && attempt < 60; attempt++)
      connect = await getter().catch(()=>new Promise<undefined>(done=>setTimeout(done, 100)));
    if (!connect || model.isDisposed()) return null;
    const worker = await connect(model.uri) as unknown as { semanticTokens(file: string, start: number, length: number): Promise<number[]> };
    const version = model.getVersionId();
    const spans = await worker.semanticTokens(model.uri.toString(), 0, length);
    if (model.isDisposed() || model.getVersionId() !== version) return null;
    const data: number[] = [];
    let line = 0, column = 0;
    for (let n = 0; n + 2 < spans.length; n += 3) {
      const type = (spans[n + 2] >> 8) - 1, bits = spans[n + 2] & 255;
      if (type < 0 || type >= tokenTypes.length) continue;
      const at = model.getPositionAt(spans[n]);
      const row = at.lineNumber - 1, start = at.column - 1;
      // The compiler orders modifiers declaration, static, async, readonly: swap the first and fourth bit.
      const modifiers = (bits & ~9) | (bits & 1) << 3 | (bits & 8) >> 3;
      data.push(row - line, row === line ? start - column : start, spans[n + 1], type, modifiers);
      line = row; column = start;
    }
    return { data: new Uint32Array(data) };
  },
  releaseDocumentSemanticTokens() {}
};
monaco.languages.registerDocumentSemanticTokensProvider(['typescript','javascript'], semantics);

// Semantic tokens for languages served by a language server on this machine.
// The main process owns the server; a document gets a source through serve().
// Servers name their token types freely, so their legend is mapped onto this one,
// which is what the theme below has rules for. Unknown types keep their grammar colour.
const served = ['c','cpp','objective-c','swift','go','rust','python'];
const servedTypes = ['namespace','type','class','enum','interface','struct','typeParameter','parameter','variable',
  'property','enumMember','event','function','method','macro','decorator','comment','keyword'];
const servedModifiers = ['readonly','static','async','declaration','defaultLibrary','local','deprecated','abstract'];
const typeAlias: Record<string, string> = { typeAlias: 'type', builtinType: 'type', concept: 'interface', union: 'struct',
  module: 'namespace', selfParameter: 'parameter', clsParameter: 'parameter', selfKeyword: 'keyword',
  selfTypeKeyword: 'keyword', builtinConstant: 'enumMember', constParameter: 'typeParameter', lifetime: 'typeParameter',
  attribute: 'decorator', builtinAttribute: 'decorator', derive: 'decorator', field: 'property', constant: 'variable' };
const modifierAlias: Record<string, string> = { definition: 'declaration', functionScope: 'local', constant: 'readonly',
  library: 'defaultLibrary', builtin: 'defaultLibrary' };
const sources = new WeakMap<monaco.editor.ITextModel, TokenSource>();
const servedChange = new monaco.Emitter<void>();
const servedTokens: monaco.languages.DocumentSemanticTokensProvider = {
  onDidChange: servedChange.event,
  getLegend: ()=>({ tokenTypes: servedTypes, tokenModifiers: servedModifiers }),
  async provideDocumentSemanticTokens(model) {
    const source = sources.get(model);
    if (!source || model.getValueLength() > semanticLimit) return null;
    const version = model.getVersionId();
    const reply = await source().catch(()=>null);
    if (!reply || model.isDisposed() || model.getVersionId() !== version) return null;
    const types = reply.types.map(name=>servedTypes.indexOf(typeAlias[name] ?? name));
    const bits = reply.modifiers.map(name=>{ const at = servedModifiers.indexOf(modifierAlias[name] ?? name); return at < 0 ? 0 : 1 << at; });
    // Tokens are relative to the previous one, so a dropped token hands its offset to the next.
    const data: number[] = [];
    let line = 0, column = 0, row = 0, start = 0;
    for (let n = 0; n + 4 < reply.data.length; n += 5) {
      row += reply.data[n]; start = reply.data[n] ? reply.data[n + 1] : start + reply.data[n + 1];
      const type = types[reply.data[n + 3]] ?? -1;
      if (type < 0 || !reply.data[n + 2]) continue;
      let modifiers = 0;
      for (let bit = 0, set = reply.data[n + 4]; set && bit < bits.length; bit++, set >>>= 1) if (set & 1) modifiers |= bits[bit];
      data.push(row - line, row === line ? start - column : start, reply.data[n + 2], type, modifiers);
      line = row; column = start;
    }
    return { data: new Uint32Array(data) };
  },
  releaseDocumentSemanticTokens() {}
};
monaco.languages.registerDocumentSemanticTokensProvider(served, servedTokens);

// Hover text from the same servers. What a server sends comes out of whatever the project and its
// dependencies contain, so it is shown as untrusted Markdown: no HTML, no command links. Remote
// images are already stopped by the page's content security policy, and no link opens anything.
const assists = new WeakMap<monaco.editor.ITextModel, Assist>();
const untrusted = (value: string): monaco.IMarkdownString=>({ value, isTrusted: false, supportHtml: false, supportThemeIcons: false });
function hoverText(part: HoverPart) {
  if (part.kind === 'markdown') return untrusted(part.value);
  if (part.kind === 'plaintext') return untrusted(part.value.replace(/[\\`*_{}[\]()#+\-.!~<>|&]/g, '\\$&').replace(/\r?\n/g, '  \n'));
  // A fence longer than any run of backticks inside cannot be closed by the content.
  const fence = '`'.repeat(Math.max(3, ...(part.value.match(/`+/g) ?? []).map(run=>run.length + 1)));
  return untrusted(fence + (part.language ?? '') + '\n' + part.value + '\n' + fence);
}
const servedHover: monaco.languages.HoverProvider = {
  async provideHover(model, position, token) {
    const assist = assists.get(model);
    if (!assist?.hover) return null;
    const version = model.getVersionId();
    const reply = await assist.hover(position.lineNumber - 1, position.column - 1).catch(()=>null);
    if (!reply?.parts.length || token.isCancellationRequested || model.isDisposed() || model.getVersionId() !== version) return null;
    const range = reply.range;
    return { contents: reply.parts.map(hoverText), range: range ? model.validateRange(
      new monaco.Range(range.line + 1, range.character + 1, range.endLine + 1, range.endCharacter + 1)) : undefined };
  }
};
monaco.languages.registerHoverProvider(served, servedHover);
monaco.editor.registerLinkOpener({ open: ()=>true });
// Go to definition is an editor action rather than Monaco's own: that one wants a model for every
// target, while here another file is opened by app.js through the project's normal file reading.
const defineKeys: (()=>void)[] = [];
// "Add to chat" in the context menu: the application turns the file and the selected lines into a
// reference in an assistant's input. A selection that ends at the start of a line stops on the line before.
function addMention(target: monaco.editor.IStandaloneCodeEditor) {
  target.addAction({ id: 'agentterm.mention', label: '添加至聊天', contextMenuGroupId: 'navigation', contextMenuOrder: 0,
    run: ()=>{
      const at = target.getSelection();
      if (!at || at.isEmpty()) return api.onmention?.(0, 0);
      const last = at.endColumn === 1 && at.endLineNumber > at.startLineNumber ? at.endLineNumber - 1 : at.endLineNumber;
      api.onmention?.(at.startLineNumber, last);
    } });
}
function addDefine(target: monaco.editor.IStandaloneCodeEditor) {
  const offered = target.createContextKey<boolean>('agenttermDefine', false);
  const sync = ()=>{ const model = target.getModel(); offered.set(!!model && !!assists.get(model)?.define); };
  const go = (at: monaco.IPosition | null)=>{
    const model = target.getModel();
    if (model && at) assists.get(model)?.define?.(at.lineNumber - 1, at.column - 1);
  };
  defineKeys.push(sync);
  target.onDidChangeModel(sync);
  target.addAction({ id: 'agentterm.define', label: '转到定义', keybindings: [monaco.KeyCode.F12], precondition: 'agenttermDefine',
    contextMenuGroupId: 'navigation', contextMenuOrder: 1, run: ()=>go(target.getPosition()) });
  // ⌘ click (Ctrl click elsewhere). Multiple cursors use Alt, so the gesture is free.
  const mac = /Mac/i.test(navigator.platform);
  target.onMouseUp(event=>{
    if (event.target.type !== monaco.editor.MouseTargetType.CONTENT_TEXT || !event.event.leftButton) return;
    if ((mac ? event.event.metaKey : event.event.ctrlKey) && !event.event.altKey && target.getSelection()?.isEmpty()) go(event.target.position);
  });
}
// Diagnostics become markers under one owner, so replacing or clearing them leaves other checks alone.
const markerOwner = 'agentterm-lsp';
const severities = [monaco.MarkerSeverity.Error, monaco.MarkerSeverity.Error, monaco.MarkerSeverity.Warning,
  monaco.MarkerSeverity.Info, monaco.MarkerSeverity.Hint];
monaco.editor.onDidChangeMarkers(changed=>{ if (shown && changed.some(uri=>uri.toString() === shown!.model.uri.toString())) cursorMoved(); });
// Plugins can add servers for more languages. Registration is never undone: without a token
// source or an assist the providers answer null and the grammar colours stay.
function serveLanguages(languages: string[]) {
  const known = new Set(monaco.languages.getLanguages().map(language=>language.id));
  const fresh = [...new Set(languages)].filter(id=>typeof id === 'string' && known.has(id) && !served.includes(id));
  if (!fresh.length) return;
  served.push(...fresh);
  monaco.languages.registerDocumentSemanticTokensProvider(fresh, servedTokens);
  monaco.languages.registerHoverProvider(fresh, servedHover);
}

const themeBase: monaco.editor.IStandaloneThemeData = {
  base: 'vs-dark', inherit: true,
  rules: [
    // Grammar tokens.
    { token: 'comment', foreground: '7f8798' }, { token: 'keyword', foreground: 'c5a2ff' },
    { token: 'string', foreground: 'e9c176' }, { token: 'number', foreground: '95f0df' },
    { token: 'tag', foreground: '7db4ff' }, { token: 'attribute.name', foreground: '88e9b9' },
    { token: 'delimiter', foreground: 'b8bcc6' }, { token: 'regexp', foreground: 'ff9cc2' },
    // Semantic tokens: every type needs a rule, otherwise it falls back to the plain foreground.
    { token: 'type', foreground: '5fd0e6' }, { token: 'class', foreground: '62dec3' },
    { token: 'interface', foreground: '9be28f', fontStyle: 'italic' }, { token: 'enum', foreground: 'ffb86b' },
    { token: 'enumMember', foreground: 'ffd78f' }, { token: 'namespace', foreground: 'ff9cc2' },
    { token: 'typeParameter', foreground: 'd8bdff', fontStyle: 'italic' },
    { token: 'parameter', foreground: 'f2a981', fontStyle: 'italic' },
    { token: 'variable', foreground: 'c3cfee' }, { token: 'variable.readonly', foreground: '8fb3ff' },
    { token: 'property', foreground: 'd9c7a8' }, { token: 'property.readonly', foreground: 'cdb38a' },
    { token: 'function', foreground: '7db4ff' }, { token: 'method', foreground: '7db4ff' },
    { token: 'function.async', foreground: '7db4ff', fontStyle: 'underline' },
    { token: 'method.static', foreground: '7db4ff', fontStyle: 'bold' }, { token: 'property.static', foreground: 'd9c7a8', fontStyle: 'bold' },
    // Types that only language servers report.
    { token: 'struct', foreground: '62dec3' }, { token: 'macro', foreground: 'ff9cc2' },
    { token: 'event', foreground: 'ffd78f' }, { token: 'decorator', foreground: 'd8bdff' }
  ],
  colors: {
    'editor.background': '#071e24', 'editor.foreground': '#deeee7',
    'editorLineNumber.foreground': '#648786', 'editorLineNumber.activeForeground': '#c4d3d3',
    'editorCursor.foreground': '#50f9bf', 'editor.selectionBackground': '#3b806899',
    'editor.inactiveSelectionBackground': '#3b806855', 'editor.lineHighlightBackground': '#0e272d',
    'editor.lineHighlightBorder': '#00000000', 'editorGutter.background': '#071e24',
    'editorWidget.background': '#0f2a31', 'editorWidget.border': '#2b5059',
    'editorSuggestWidget.background': '#0f2a31', 'editorHoverWidget.background': '#0f2a31',
    'input.background': '#112c33', 'input.border': '#294d56', 'focusBorder': '#4cbe97',
    'editor.findMatchBackground': '#50f9bf55', 'editor.findMatchHighlightBackground': '#50f9bf26',
    'editorIndentGuide.background1': '#15333b', 'editorIndentGuide.activeBackground1': '#2b5059',
    'scrollbarSlider.background': '#294d5699', 'scrollbarSlider.hoverBackground': '#3c616a',
    'scrollbarSlider.activeBackground': '#547271', 'editorOverviewRuler.border': '#00000000',
    'diffEditor.insertedTextBackground': '#61f6c326', 'diffEditor.removedTextBackground': '#ff938b26',
    'diffEditor.insertedLineBackground': '#0d3a2f80', 'diffEditor.removedLineBackground': '#381f2780',
    'menu.background': '#0f2a31', 'menu.foreground': '#e3f0eb', 'menu.selectionBackground': '#183e34',
    'menu.border': '#2b5059', 'editorBracketMatch.border': '#4cbe97', 'editorBracketMatch.background': '#50f9bf1c'
  }
};
monaco.editor.defineTheme('agentterm', themeBase);
// What a light plugin theme starts from. The same tokens as above, every one at 4.5:1 or more on white.
const lightBase: monaco.editor.IStandaloneThemeData = {
  base: 'vs', inherit: true,
  rules: [
    { token: 'comment', foreground: '6e7781' }, { token: 'keyword', foreground: 'cf222e' },
    { token: 'string', foreground: '0a3069' }, { token: 'number', foreground: '0550ae' },
    { token: 'tag', foreground: '116329' }, { token: 'attribute.name', foreground: '0550ae' },
    { token: 'delimiter', foreground: '57606a' }, { token: 'regexp', foreground: '116329' },
    { token: 'type', foreground: '953800' }, { token: 'class', foreground: '953800' },
    { token: 'interface', foreground: '953800', fontStyle: 'italic' }, { token: 'enum', foreground: '953800' },
    { token: 'enumMember', foreground: '0550ae' }, { token: 'namespace', foreground: '953800' },
    { token: 'typeParameter', foreground: '953800', fontStyle: 'italic' },
    { token: 'parameter', foreground: '24292f', fontStyle: 'italic' },
    { token: 'variable', foreground: '24292f' }, { token: 'variable.readonly', foreground: '0550ae' },
    { token: 'property', foreground: '0550ae' }, { token: 'property.readonly', foreground: '0550ae' },
    { token: 'function', foreground: '8250df' }, { token: 'method', foreground: '8250df' },
    { token: 'function.async', foreground: '8250df', fontStyle: 'underline' },
    { token: 'method.static', foreground: '8250df', fontStyle: 'bold' }, { token: 'property.static', foreground: '0550ae', fontStyle: 'bold' },
    { token: 'struct', foreground: '953800' }, { token: 'macro', foreground: '8250df' },
    { token: 'event', foreground: '0550ae' }, { token: 'decorator', foreground: '8250df' }
  ],
  colors: {
    'editor.background': '#ffffff', 'editor.foreground': '#1f2328',
    'editorLineNumber.foreground': '#8c959f', 'editorLineNumber.activeForeground': '#1f2328',
    'editorCursor.foreground': '#0969da', 'editor.selectionBackground': '#0969da33',
    'editor.inactiveSelectionBackground': '#0969da1a', 'editor.lineHighlightBackground': '#eaeef280',
    'editor.lineHighlightBorder': '#00000000', 'editorGutter.background': '#ffffff',
    'editorWidget.background': '#f6f8fa', 'editorWidget.border': '#d0d7de',
    'editorSuggestWidget.background': '#f6f8fa', 'editorHoverWidget.background': '#f6f8fa',
    'input.background': '#ffffff', 'input.border': '#d0d7de', 'focusBorder': '#0969da',
    'editor.findMatchBackground': '#bf8700aa', 'editor.findMatchHighlightBackground': '#fae17d80',
    'editorIndentGuide.background1': '#eaeef2', 'editorIndentGuide.activeBackground1': '#d0d7de',
    'scrollbarSlider.background': '#8c959f33', 'scrollbarSlider.hoverBackground': '#8c959f66',
    'scrollbarSlider.activeBackground': '#8c959f99', 'editorOverviewRuler.border': '#00000000',
    'diffEditor.insertedTextBackground': '#1a7f3740', 'diffEditor.removedTextBackground': '#cf222e38',
    'diffEditor.insertedLineBackground': '#1a7f371f', 'diffEditor.removedLineBackground': '#cf222e1a',
    'menu.background': '#f6f8fa', 'menu.foreground': '#1f2328', 'menu.selectionBackground': '#0969da26',
    'menu.selectionForeground': '#1f2328', 'menu.border': '#d0d7de',
    'editorBracketMatch.border': '#0969da', 'editorBracketMatch.background': '#0969da1c'
  }
};
// A plugin theme is the built-in one with some colours replaced. Only hex colours are accepted,
// written out in full because token rules take six or eight digits without the hash.
function hex(value: unknown) {
  if (typeof value !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) return '';
  return value.length === 4 ? '#' + [...value.slice(1)].map(digit=>digit + digit).join('') : value;
}
const family: Record<string,string> = {
  comment: 'comment', keyword: 'keyword', string: 'string', regexp: 'string', number: 'number',
  type: 'type', class: 'type', interface: 'type', enum: 'type', struct: 'type', typeParameter: 'type', namespace: 'type',
  function: 'function', method: 'function', macro: 'function', decorator: 'function',
  variable: 'variable', parameter: 'variable', property: 'variable', enumMember: 'variable', event: 'variable'
};
function applyTheme(theme: PluginTheme | null) {
  // Editors created later name their theme in the options, which would switch it back.
  options.theme = theme ? 'agentterm-plugin' : 'agentterm';
  if (!theme) return monaco.editor.setTheme('agentterm');
  const light = theme.appearance === 'light', base = light ? lightBase : themeBase;
  const colors = { ...base.colors };
  const paint = (value: unknown, ...names: string[])=>{ const color = hex(value); if (color) for (const name of names) colors[name] = color; };
  paint(theme.terminal?.background ?? theme.colors?.bg, 'editor.background', 'editorGutter.background');
  paint(theme.terminal?.foreground ?? theme.colors?.ink, 'editor.foreground');
  paint(theme.terminal?.cursor ?? theme.colors?.accent, 'editorCursor.foreground');
  paint(theme.colors?.tile, 'editorWidget.background', 'editorSuggestWidget.background', 'editorHoverWidget.background', 'menu.background', 'input.background');
  paint(theme.colors?.line, 'editorWidget.border', 'menu.border', 'input.border', 'editorIndentGuide.background1');
  paint(theme.colors?.muted, 'editorLineNumber.foreground');
  paint(theme.colors?.ink, 'editorLineNumber.activeForeground', 'menu.foreground');
  paint(theme.colors?.tile, 'editor.lineHighlightBackground');
  paint(theme.colors?.accent, 'focusBorder', 'editorBracketMatch.border');
  // Translucent ones: the theme's colour with the built-in theme's opacity.
  const tint = (value: unknown, alpha: string, ...names: string[])=>{ const color = hex(value); if (color) paint(color.slice(0, 7) + alpha, ...names); };
  if (light) {
    // On a light surface the border colour is too pale to mark a selection, so the accent does it;
    // the find highlight stays amber so that it cannot be taken for the selection.
    tint(theme.colors?.accent, '33', 'editor.selectionBackground');
    tint(theme.colors?.accent, '26', 'menu.selectionBackground');
    tint(theme.colors?.accent, '1a', 'editor.inactiveSelectionBackground');
    tint(theme.colors?.muted, '40', 'scrollbarSlider.background');
    tint(theme.colors?.muted, '73', 'scrollbarSlider.hoverBackground');
    tint(theme.colors?.muted, 'a6', 'scrollbarSlider.activeBackground');
    tint(theme.colors?.line, '80', 'editor.lineHighlightBackground');
    paint(theme.colors?.line, 'editorIndentGuide.activeBackground1');
    tint(theme.colors?.line, '80', 'editorIndentGuide.background1');
    paint(theme.colors?.ink, 'menu.selectionForeground');
  } else {
    tint(theme.colors?.line, 'cc', 'editor.selectionBackground', 'menu.selectionBackground');
    tint(theme.colors?.line, '77', 'editor.inactiveSelectionBackground');
    tint(theme.colors?.line, '99', 'scrollbarSlider.background');
    tint(theme.colors?.muted, '99', 'scrollbarSlider.hoverBackground', 'scrollbarSlider.activeBackground');
    tint(theme.colors?.accent, '55', 'editor.findMatchBackground');
    tint(theme.colors?.accent, '26', 'editor.findMatchHighlightBackground');
  }
  tint(theme.colors?.accent, '1c', 'editorBracketMatch.background');
  // A theme names seven colours; every other token follows the nearest of them (a class is a type,
  // a parameter is a variable) and keeps its own italic or bold.
  const rules = base.rules.map(rule=>{
    const color = hex(theme.editor?.[family[rule.token.split('.')[0]]]);
    return color ? { ...rule, foreground: color.slice(1) } : rule;
  });
  monaco.editor.defineTheme('agentterm-plugin', { base: base.base, inherit: true, rules, colors });
  monaco.editor.setTheme('agentterm-plugin');
}

// Same face and size as the terminal (Web/bridge.js).
const options: monaco.editor.IStandaloneEditorConstructionOptions = {
  theme: 'agentterm', automaticLayout: true, fontFamily: 'Menlo, "SF Mono", "PingFang SC", monospace',
  fontSize: 13, lineHeight: 20, minimap: { enabled: false }, scrollBeyondLastLine: false,
  renderWhitespace: 'selection', smoothScrolling: false, fixedOverflowWidgets: true,
  stickyScroll: { enabled: false }, links: false, unusualLineTerminators: 'off',
  lineNumbersMinChars: 4, padding: { top: 8, bottom: 8 }, wordWrap: 'off', tabSize: 4,
  scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, useShadows: false },
  bracketPairColorization: { enabled: true }, guides: { indentation: true },
  'semanticHighlighting.enabled': true,
  ariaLabel: '文件内容'
};

let serial = 0, shown: Doc | null = null;
let container: HTMLElement, single: HTMLElement, double: HTMLElement;
let editor: monaco.editor.IStandaloneCodeEditor | undefined;
let diff: monaco.editor.IStandaloneDiffEditor | undefined;
let original: monaco.editor.ITextModel | undefined;
const cursorMoved = ()=>api.oncursor?.();

class Doc implements EditorDocument {
  onchange?: ()=>void;
  model: monaco.editor.ITextModel;
  view: monaco.editor.ICodeEditorViewState | null = null;
  private clean: number;
  private forced = false;
  constructor(path: string, text: string) {
    // The numbered authority keeps equal relative paths of two projects apart;
    // the path keeps its extension so Monaco can pick the language.
    this.model = monaco.editor.createModel(text, undefined,
      monaco.Uri.from({ scheme: 'agentterm', authority: 'doc' + ++serial, path: '/' + path }));
    this.clean = this.model.getAlternativeVersionId();
    this.model.onDidChangeContent(()=>this.onchange?.());
  }
  // The model keeps the file's own line ending (CRLF stays CRLF) and BOM.
  text() { return this.model.getValue(monaco.editor.EndOfLinePreference.TextDefined, true); }
  dirty() { return this.forced || this.model.getAlternativeVersionId() !== this.clean; }
  mark() { return this.model.getAlternativeVersionId(); }
  saved(mark = this.mark()) { this.clean = mark; this.forced = false; }
  touch() { this.forced = true; }
  // Replace the content with what is on disk as one undoable edit, keeping
  // the cursor and scroll position. Undo brings an abandoned draft back.
  load(text: string) {
    const live = shown === this && editor ? editor.saveViewState() : null;
    if (text !== this.text()) {
      const crlf = (text.match(/\r\n/g)?.length ?? 0) * 2 > (text.match(/\n/g)?.length ?? 0);
      this.model.pushStackElement();
      this.model.pushEOL(crlf ? monaco.editor.EndOfLineSequence.CRLF : monaco.editor.EndOfLineSequence.LF);
      this.model.pushEditOperations(null, [{ range: this.model.getFullModelRange(), text }], ()=>null);
      this.model.pushStackElement();
    }
    this.saved();
    if (live) editor!.restoreViewState(live);
    this.onchange?.();
  }
  info() {
    const at = (shown === this && activeEditor()?.getPosition()) || { lineNumber: 1, column: 1 };
    return { line: at.lineNumber, column: at.column, lines: this.model.getLineCount(),
      eol: this.model.getEOL() === '\r\n' ? 'CRLF' as const : 'LF' as const,
      language: this.model.getLanguageId() };
  }
  version() { return this.model.getVersionId(); }
  serve(source: TokenSource | null) {
    if (source) sources.set(this.model, source); else sources.delete(this.model);
    servedChange.fire();
  }
  refresh() { if (sources.has(this.model)) servedChange.fire(); }
  assist(assist: Assist | null) {
    if (assist) assists.set(this.model, assist); else assists.delete(this.model);
    for (const sync of defineKeys) sync();
  }
  problems(items: Problem[]) {
    if (this.model.isDisposed()) return;
    monaco.editor.setModelMarkers(this.model, markerOwner, items.map(item=>({
      severity: severities[item.severity] ?? monaco.MarkerSeverity.Error, message: item.message,
      source: item.source || undefined, code: item.code || undefined, tags: item.tags,
      startLineNumber: item.line + 1, startColumn: item.character + 1, endLineNumber: item.endLine + 1, endColumn: item.endCharacter + 1 })));
  }
  counts() {
    const found = { errors: 0, warnings: 0, infos: 0, hints: 0 };
    for (const marker of monaco.editor.getModelMarkers({ resource: this.model.uri }))
      found[marker.severity === monaco.MarkerSeverity.Error ? 'errors' : marker.severity === monaco.MarkerSeverity.Warning ? 'warnings'
        : marker.severity === monaco.MarkerSeverity.Info ? 'infos' : 'hints']++;
    return found;
  }
  dispose() {
    if (shown === this) { leaveCompare(); editor?.setModel(null); shown = null; }
    this.model.dispose();
  }
}

function comparing() { return !!diff && !double.hidden; }
function activeEditor() { return comparing() ? diff!.getModifiedEditor() : editor; }
function leaveCompare() {
  if (!diff) return;
  diff.setModel(null);
  original?.dispose();
  original = undefined;
  double.hidden = true;
  single.hidden = false;
}
function place(host: HTMLElement) {
  if (!container) {
    container = document.createElement('div');
    container.className = 'monacoHost';
    single = container.appendChild(document.createElement('div'));
    double = container.appendChild(document.createElement('div'));
    // The context menu is drawn in a shadow root beside the editor, not inside it, where the theme's
    // colour variables are not defined: it came out without a background, in black. Monaco defines
    // them on this class too, and custom properties are inherited into a shadow tree from its host.
    single.className = double.className = 'monaco-component';
    double.hidden = true;
    editor = monaco.editor.create(single, { ...options, model: null });
    editor.onDidChangeCursorPosition(cursorMoved);
    addDefine(editor);
    addMention(editor);
  }
  // Moving the node keeps the editor instance, its models and undo stacks
  // while the surrounding panel is re-rendered by app.js.
  if (container.parentElement !== host) host.replaceChildren(container);
}
function swap(doc: Doc) {
  if (shown === doc) return;
  if (shown && editor!.getModel() === shown.model) shown.view = editor!.saveViewState();
  editor!.setModel(doc.model);
  if (doc.view) editor!.restoreViewState(doc.view);
  shown = doc;
}

const api: AgentTermEditor = {
  colorize,
  create: (path, text)=>new Doc(path, text),
  show(host, doc, line, column) {
    place(host);
    leaveCompare();
    swap(doc as Doc);
    if (line) {
      const at = (doc as Doc).model.validatePosition({ lineNumber: line, column: column || 1 });
      editor!.setPosition(at);
      editor!.revealLineInCenter(at.lineNumber);
    }
    editor!.layout();
    cursorMoved();
  },
  compare(host, doc, text) {
    place(host);
    swap(doc as Doc);
    if (!diff) {
      diff = monaco.editor.createDiffEditor(double, { ...options, originalEditable: false,
        renderSideBySide: true, useInlineViewWhenSpaceIsLimited: true, renderSideBySideInlineBreakpoint: 620,
        renderOverviewRuler: false, hideUnchangedRegions: { enabled: true } });
      diff.getModifiedEditor().onDidChangeCursorPosition(cursorMoved);
      addDefine(diff.getModifiedEditor());
      addMention(diff.getModifiedEditor());
    }
    const model = (doc as Doc).model;
    if (diff.getModel()?.modified !== model || original?.getValue() !== text) {
      diff.setModel(null);
      original?.dispose();
      original = monaco.editor.createModel(text, model.getLanguageId());
      diff.setModel({ original, modified: model });
    }
    single.hidden = true;
    double.hidden = false;
    diff.layout();
  },
  // Read-only previews. SVG is shown through <img>, where scripts and
  // external references are inert. Markdown is rendered without raw HTML,
  // sanitised, and stripped of anything that would fetch or navigate.
  preview(host, kind, text) {
    const view = document.createElement('div');
    view.className = 'preview scroll selectable ' + kind;
    if (kind === 'svg') {
      const image = view.appendChild(document.createElement('img'));
      image.alt = 'SVG 预览';
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    } else {
      const html = markdown.parse(text) as string;
      const clean = DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true }, RETURN_DOM_FRAGMENT: true,
        FORBID_TAGS: ['style','form','input','button','textarea','select','option','iframe','video','audio',
          'source','picture','svg','math','link','meta','base','object','embed','dialog'],
        FORBID_ATTR: ['style','srcset','class','id','name','action','formaction','background','poster','ping']
      });
      for (const link of clean.querySelectorAll('a')) {
        const href = link.getAttribute('href');
        link.removeAttribute('href');
        link.removeAttribute('target');
        if (href) link.title = href;
      }
      for (const image of clean.querySelectorAll('img')) {
        if (/^data:image\/(png|jpeg|gif|webp);base64,/i.test(image.getAttribute('src') ?? '')) continue;
        const label = document.createElement('span');
        label.className = 'dim';
        label.textContent = '[图片：' + (image.getAttribute('alt') || image.getAttribute('src') || '') + ']';
        image.replaceWith(label);
      }
      view.append(clean);
    }
    host.replaceChildren(view);
  },
  reveal(line, column) {
    const target = activeEditor(), model = target?.getModel();
    if (!target || !model) return;
    const at = model.validatePosition({ lineNumber: line, column });
    target.setPosition(at);
    target.revealPositionInCenterIfOutsideViewport(at);
    target.focus();
  },
  focus() { activeEditor()?.focus(); },
  hasFocus() { return !!container?.isConnected && container.contains(document.activeElement); },
  run(action) {
    const target = activeEditor();
    if (!target) return;
    target.focus();
    target.trigger('menu', { find: 'actions.find', replace: 'editor.action.startFindReplaceAction',
      undo: 'undo', redo: 'redo', selectAll: 'editor.action.selectAll', gotoLine: 'editor.action.gotoLine',
      nextProblem: 'editor.action.marker.next' }[action], null);
  },
  theme: applyTheme,
  serveLanguages
};
window.agentTermEditor = api;
// The editor loads after the workbench: pick up what plugins had already set.
if (window.agentTermPluginState) { serveLanguages(window.agentTermPluginState.languages); applyTheme(window.agentTermPluginState.theme); }
// Raw HTML inside Markdown is shown as text, never interpreted: nothing with
// handlers or remote references reaches a parser. DOMPurify stays as a second layer.
const markdown = new Marked({ async: false, gfm: true, renderer: { html: token=>escapeHTML(token.text) } });

// Grammar colouring for text shown outside the editor, e.g. diff lines.
// Returns one HTML string per input line. The result is rebuilt from text
// nodes and a class whitelist, so untrusted input can only ever become
// <span class="mtkN"> elements with escaped text. Large inputs stay plain.
const colorizeLimit = 256 * 1024, colorizeLines = 5000, known = new Map<string, string>(), loaded = new Set<string>();
const escapeHTML = (text: string)=>text.replace(/[&<>"']/g, ch=>'&#' + ch.charCodeAt(0) + ';');
function languageOf(path: string) {
  const name = path.split('/').pop() ?? '', key = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() + '|' + name : name;
  let id = known.get(key);
  if (!id) {
    const probe = monaco.editor.createModel('', undefined, monaco.Uri.from({ scheme: 'agentterm', authority: 'probe', path: '/' + ++serial + '/' + name }));
    id = probe.getLanguageId();
    probe.dispose();
    if (known.size < 500) known.set(key, id);
  }
  return id;
}
async function colorize(text: string, path: string): Promise<string[]> {
  const lines = String(text).split(/\r\n|\n|\r/), plain = ()=>lines.map(escapeHTML);
  const language = languageOf(String(path));
  if (text.length > colorizeLimit || lines.length > colorizeLines || language === 'plaintext') return plain();
  let rows: string[] = [];
  try {
    // A grammar that is still loading yields uncoloured output once; give it a moment.
    for (let attempt = 0; attempt < 4; attempt++) {
      const html = await monaco.editor.colorize(lines.join('\n'), language, { tabSize: 4 });
      rows = html.split('<br/>');
      if (loaded.has(language) || new Set(html.match(/mtk\d+/g)).size > 1) { loaded.add(language); break; }
      await new Promise(done=>setTimeout(done, 250));
    }
  } catch { return plain(); }
  const inert = new DOMParser();
  return lines.map((line, index)=>{
    if (!line || line.length > 2000 || rows[index] === undefined) return escapeHTML(line);
    let html = '', seen = '';
    for (const span of inert.parseFromString(rows[index], 'text/html').querySelectorAll('span')) {
      if (span.querySelector('span')) continue;
      const part = (span.textContent ?? '').replace(/\u00a0/g, ' ');
      const classes = [...span.classList].filter(name=>/^mtk[a-z0-9]+$/.test(name)).join(' ');
      html += classes ? '<span class="' + classes + '">' + escapeHTML(part) + '</span>' : escapeHTML(part);
      seen += part;
    }
    // The colouriser expands tabs to spaces; any other difference keeps the exact text uncoloured.
    return seen.replace(/\s+/g, '') === line.replace(/\s+/g, '') ? html : escapeHTML(line);
  });
}

