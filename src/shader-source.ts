// Strip comments and redundant whitespace while keeping preprocessor lines
// intact. Smaller shader strings lower bundle size and GPU compile time.
export function compactShader(source: string) {
  return source
    .replace(/\/\/[^\n]*/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .split('\n')
    .map((line) =>
      line.startsWith('#') ? line : line.replace(/\s*([{}();,<>+*/=!?:[\]|&])\s*/g, '$1')
    )
    .join('\n')
    .trim()
}
