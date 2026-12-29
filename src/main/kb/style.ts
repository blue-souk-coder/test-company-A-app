import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { main, type Found } from 'markdownlint-cli2'

/** A repository that never chose formatting rules is held to the plain ones every new Knowledge Base starts with, and not to line lengths nobody asked for. */
function rules(dir: string, dataDir: string): string[] {
  if (readdirSync(dir).some((f) => /^\.markdownlint(-cli2)?\.(jsonc?|ya?ml|[cm]js)$/.test(f))) return []
  const at = join(dataDir, '.markdownlint-cli2.jsonc'); writeFileSync(at, JSON.stringify({ config: { MD013: false, MD025: { front_matter_title: '' }, MD041: { front_matter_title: '' }, MD024: { siblings_only: true }, MD060: false } }))
  return ['--config', at]
}
/** The same formatting checker GitHub runs, inside the app. Rules written as a program are skipped here and left to GitHub: nothing from a Knowledge Base is run. */
export async function style(dir: string, dataDir: string, pages: string[], fix = false): Promise<string[]> {
  if (!pages.length) return []
  let said: string[] = []
  const read = ({ results }: Found) => { said = results.map((r) => `${r.fileName}:${r.lineNumber}${r.errorRange?.[0] ? `:${r.errorRange[0]}` : ''} ${r.ruleNames.join('/')} ${r.ruleDescription}${r.errorDetail ? ` [${r.errorDetail}]` : ''}${r.errorContext ? ` [Context: "${r.errorContext}"]` : ''}`) }
  // Taken straight from the checker, so a company's own way of printing results cannot hide any
  await main({ directory: dir, argv: [...rules(dir, dataDir), ...(fix ? ['--fix'] : []), ...pages.map((f) => `:${f}`)], noImport: true, optionsOverride: { outputFormatters: [[read]] } })
  return said
}
