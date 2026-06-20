// The winning variant's prompt IS the measured artifact. Packaging any other prompt under the
// winner's quality bar stamps a measured score onto an unmeasured prompt — refuse, never fall back
// (hardening-3; the old behavior silently substituted the alphabetically-first variant).
export function resolveWinnerVariant(variant: string, availableMdFiles: string[]): string {
  if (!availableMdFiles.includes(`${variant}.md`)) {
    throw new Error(
      `winning variant '${variant}' has no variants/${variant}.md `
      + `(found: ${availableMdFiles.join(', ') || 'none'}) — refusing to substitute another prompt`,
    )
  }
  return variant
}
