declare module 'word-extractor' { export default class { extract(from: string | Buffer): Promise<{ getBody(o?: { filterUnicode?: boolean }): string }> } }
