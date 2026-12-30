/** Words that fit the computer in use. Known the moment the app opens, and it never changes while it runs. */
type Bridge = { bridge?: { os?: string } }
const os = typeof document === 'undefined' ? process.env.TCA_TEST_OS ?? process.platform : (globalThis as Bridge).bridge?.os ?? 'darwin'
export const WINDOWS = os === 'win32'
/** As in "on this Mac". */
export const PC = WINDOWS ? 'computer' : 'Mac'
/** Where a key is kept, as in "it stays in". */
export const KEEP = WINDOWS ? 'Windows\u2019 protected storage' : 'this Mac\u2019s Keychain'
/** The key held down for a shortcut. */
export const held = (e: { ctrlKey: boolean; metaKey: boolean }) => (WINDOWS ? e.ctrlKey : e.metaKey)
