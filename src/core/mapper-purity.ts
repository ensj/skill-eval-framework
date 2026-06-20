// Static free-identifier scan for compose() mappers (hardening-3). emit captures mapper.toString()
// and inlines it into the frozen sandbox JS, so a reference to an outer-closure binding
// type-checks at authoring time but is `undefined` at runtime — the one place a type-correct
// program emits runtime-broken JS. Reject it when the composition is BUILT.
//
// Conservative lexical scan, not a parser: mappers are projection arrows by convention. We strip
// strings/comments, take identifiers, and drop (a) the arrow's own parameter names (including
// nested arrow params), (b) property accesses `.foo`, (c) object-literal keys `foo:` (preceded by
// '{' or ','), (d) sandbox-safe globals and keywords. Anything left is a free identifier.
// Known gaps (accepted): identifiers in arrow-parameter default values are treated as bound;
// block bodies with `const` locals are rejected (use expression-bodied projections);
// nested-arrow params are whitelisted body-wide; nested template literals (a template inside
// `${}`) produce false positives — use flat single-depth templates in mappers.
const SAFE_GLOBALS = new Set([
  'JSON', 'Math', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Map', 'Set',
  'undefined', 'null', 'true', 'false', 'NaN', 'Infinity',
  'isFinite', 'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent', 'decodeURIComponent',
])
const KEYWORDS = new Set([
  'return', 'const', 'let', 'var', 'if', 'else', 'for', 'of', 'in', 'while', 'do', 'switch',
  'case', 'default', 'break', 'continue', 'function', 'new', 'typeof', 'instanceof', 'void',
  'delete', 'throw', 'try', 'catch', 'finally', 'this', 'async', 'await', 'yield',
])

// Template literals must not be erased wholesale: their `${...}` interpolations are code and can
// leak outer bindings. Replace each template literal (innermost first, iterating for rare nesting)
// by a parenthesized comma-list of its interpolation contents: `a ${x.y} b ${z}` → ("" , (x.y) , (z)).
function flattenTemplateLiterals(src: string): string {
  let prev: string
  do {
    prev = src
    src = src.replace(/`(?:\\.|[^`\\])*`/g, (lit) => {
      const parts = ['""']
      for (const m of lit.matchAll(/\$\{([^{}]*)\}/g)) parts.push(`(${m[1]})`)
      return `(${parts.join(' , ')})`
    })
  } while (src !== prev && src.includes('`'))
  return src
}

function stripStringsAndComments(src: string): string {
  return src
    .replace(/`(?:\\.|[^`\\])*`/g, '""')
    // Regex literals would otherwise be scanned as identifiers (/a:/g → 'a', 'g'). Erase a
    // /.../flags span only when preceded by a punctuator where division cannot appear (or
    // start-of-body), so `s.a / s.b / s.c` stays untouched.
    .replace(/(^|[(,=:?!&|;{])\s*\/(?:\\.|[^\/\\\n])+\/[a-z]*/g, '$1 ""')
    .replace(/'(?:\\.|[^'\\])*'/g, '""')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
}

// Every identifier in a parameter-list snippet (covers `s`, `(s)`, `({ a, b })`, `([x])`).
function paramNames(head: string): Set<string> {
  const names = new Set<string>()
  for (const m of head.matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/g)) names.add(m[0])
  return names
}

export function freeIdentifiers(mapperSrc: string): string[] {
  const arrow = mapperSrc.indexOf('=>')
  if (arrow < 0) return []   // not an arrow; emit refuses such mappers elsewhere
  const params = paramNames(stripStringsAndComments(mapperSrc.slice(0, arrow)))
  // Spread tokens would otherwise let `...leaked` masquerade as a property access (the third
  // dot of `...` matches the dot group below). Erase them: `...name` becomes ` name` and is
  // judged like any other identifier.
  const body = stripStringsAndComments(flattenTemplateLiterals(mapperSrc.slice(arrow + 2)))
    .replace(/\.\.\./g, ' ')
  // Nested arrow params (e.g. `.map((e) => e.id)`) are also bound names.
  for (const m of body.matchAll(/(\(([^()]*)\)|([A-Za-z_$][A-Za-z0-9_$]*))\s*=>/g)) {
    for (const p of paramNames(m[2] ?? m[3] ?? '')) params.add(p)
  }
  const free = new Set<string>()
  const re = /(\.\s*)?([A-Za-z_$][A-Za-z0-9_$]*)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(body))) {
    const dot = m[1], name = m[2]!
    if (dot) continue                                          // property access
    // Numeric-literal suffix (1e3, 0.5e-2, 0x1f): an "identifier" glued to a digit or '.'.
    if (m.index > 0 && /[0-9.]/.test(body[m.index - 1]!)) continue
    if (params.has(name) || SAFE_GLOBALS.has(name) || KEYWORDS.has(name)) continue
    // Object-literal key? `name:` preceded (ignoring whitespace) by '{' or ','.
    const after = body.slice(re.lastIndex).match(/^\s*:/)
    if (after) {
      let i = m.index - 1
      while (i >= 0 && /\s/.test(body[i]!)) i--
      if (i < 0 || body[i] === '{' || body[i] === ',') continue
    }
    free.add(name)
  }
  return [...free].sort()
}

export function assertPureMapper(mapperSrc: string, where: string): void {
  const free = freeIdentifiers(mapperSrc)
  if (free.length) {
    throw new Error(
      `compose(): mapper for '${where}' references outer-closure bindings [${free.join(', ')}] — `
      + 'mappers must be pure functions of their scope argument: they are inlined via toString() '
      + 'and run in a sandbox where those bindings do not exist.',
    )
  }
}
