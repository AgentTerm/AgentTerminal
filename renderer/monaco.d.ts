// Monaco modules used by renderer/ts.worker.ts that ship without typings.
declare module 'monaco-editor/internal/common/initialize.js' {
  export function initialize(factory: (context: unknown, createData: unknown)=>object): void;
}
declare module 'monaco-editor/languages/features/typescript/tsWorker.js' {
  export class TypeScriptWorker {
    constructor(context: unknown, createData: unknown);
    getLanguageService(): {
      getEncodedSemanticClassifications(fileName: string, span: { start: number; length: number }, format: '2020'): { spans: number[] };
    };
  }
}
