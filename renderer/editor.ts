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
  dispose(): void;
}
/** Semantic tokens in the LSP wire format with the server's own legend, or null when there are none. */
export type TokenSource = ()=>Promise<{ types: string[]; modifiers: string[]; data: number[] } | null>;
export interface AgentTermEditor {
  oncursor?: ()=>void;
  create(path: string, text: string): EditorDocument;
  show(host: HTMLElement, doc: EditorDocument, line?: number): void;
  compare(host: HTMLElement, doc: EditorDocument, original: string): void;
  preview(host: HTMLElement, kind: 'markdown' | 'svg', text: string): void;
  focus(): void;
  hasFocus(): boolean;
  run(action: 'find' | 'replace' | 'undo' | 'redo' | 'selectAll' | 'gotoLine'): void;
  colorize(text: string, path: string): Promise<string[]>;
}
declare global {
  interface Window { agentTermEditor?: AgentTermEditor; MonacoEnvironment?: monaco.Environment }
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

monaco.editor.defineTheme('agentterm', {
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
    'editor.background': '#121317', 'editor.foreground': '#e1e4eb',
    'editorLineNumber.foreground': '#6b7180', 'editorLineNumber.activeForeground': '#c4c8d3',
    'editorCursor.foreground': '#75eac9', 'editor.selectionBackground': '#46756d99',
    'editor.inactiveSelectionBackground': '#46756d55', 'editor.lineHighlightBackground': '#1a1c21',
    'editor.lineHighlightBorder': '#00000000', 'editorGutter.background': '#121317',
    'editorWidget.background': '#1c1e24', 'editorWidget.border': '#3b3e49',
    'editorSuggestWidget.background': '#1c1e24', 'editorHoverWidget.background': '#1c1e24',
    'input.background': '#1e2026', 'input.border': '#393c46', 'focusBorder': '#5eaca0',
    'editor.findMatchBackground': '#68dfbe55', 'editor.findMatchHighlightBackground': '#68dfbe26',
    'editorIndentGuide.background1': '#24262c', 'editorIndentGuide.activeBackground1': '#3b3e49',
    'scrollbarSlider.background': '#393d4699', 'scrollbarSlider.hoverBackground': '#4b505b',
    'scrollbarSlider.activeBackground': '#5b606b', 'editorOverviewRuler.border': '#00000000',
    'diffEditor.insertedTextBackground': '#78dfab26', 'diffEditor.removedTextBackground': '#ff8a9026',
    'diffEditor.insertedLineBackground': '#15322880', 'diffEditor.removedLineBackground': '#381f2780',
    'menu.background': '#1c1e24', 'menu.foreground': '#e6e7ed', 'menu.selectionBackground': '#203633',
    'menu.border': '#3b3e49', 'editorBracketMatch.border': '#5eaca0', 'editorBracketMatch.background': '#68dfbe1c'
  }
});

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
    double.hidden = true;
    editor = monaco.editor.create(single, { ...options, model: null });
    editor.onDidChangeCursorPosition(cursorMoved);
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
  show(host, doc, line) {
    place(host);
    leaveCompare();
    swap(doc as Doc);
    if (line) {
      const at = { lineNumber: Math.min(Math.max(1, line), (doc as Doc).model.getLineCount()), column: 1 };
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
  focus() { activeEditor()?.focus(); },
  hasFocus() { return !!container?.isConnected && container.contains(document.activeElement); },
  run(action) {
    const target = activeEditor();
    if (!target) return;
    target.focus();
    target.trigger('menu', { find: 'actions.find', replace: 'editor.action.startFindReplaceAction',
      undo: 'undo', redo: 'redo', selectAll: 'editor.action.selectAll', gotoLine: 'editor.action.gotoLine' }[action], null);
  }
};
window.agentTermEditor = api;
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

