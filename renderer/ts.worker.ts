/// <reference path="./monaco.d.ts" />
// Monaco's TypeScript worker plus one call: the compiler's own semantic
// classification of a file, which the stock worker does not expose.
import { initialize } from 'monaco-editor/internal/common/initialize.js';
import { TypeScriptWorker } from 'monaco-editor/languages/features/typescript/tsWorker.js';

class SemanticWorker extends TypeScriptWorker {
  // Triples of [offset, length, ((type + 1) << 8) | modifier bits].
  async semanticTokens(fileName: string, start: number, length: number): Promise<number[]> {
    return this.getLanguageService().getEncodedSemanticClassifications(fileName, { start, length }, '2020').spans;
  }
}
self.onmessage = ()=>initialize((context, createData)=>new SemanticWorker(context, createData));
