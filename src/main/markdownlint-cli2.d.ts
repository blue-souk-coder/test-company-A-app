declare module 'markdownlint-cli2' {
  export type Found = { results: { fileName: string; lineNumber: number; ruleNames: string[]; ruleDescription: string; errorDetail?: string | null; errorContext?: string | null; errorRange?: number[] | null }[] }
  export function main(p: { directory: string; argv: string[]; noImport?: boolean; optionsOverride?: { outputFormatters?: [(f: Found) => void][] } }): Promise<number>
}
