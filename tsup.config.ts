import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { defineConfig } from 'tsup'
import { compactShader } from './src/shader-source'

const shaderFile =
  /src[\\/](?:scene[\\/])?(?:studio-shader|webgpu-studio-shader|renderer|backdrop-pass|sprite-blur-pass|group-filter-pass|group-blend-pass|group-transform-pass|webgpu-paint|webgl-refraction)\.ts$/

const shaderCompactPlugin = {
  name: 'compact-shaders',
  setup(build: {
    onLoad: (
      options: { filter: RegExp },
      callback: (args: { path: string }) => Promise<{ contents: string; loader: 'ts' }>
    ) => void
  }) {
    build.onLoad({ filter: shaderFile }, async (args) => {
      const source = await readFile(args.path, 'utf8')
      const contents = source.replace(/compactShader\((`[\s\S]*?`)\)/g, (_, literal) => {
        return `\`${compactShader(literal.slice(1, -1))}\``
      })
      return { contents, loader: 'ts' }
    })
  },
}

export default defineConfig({
  entry: ['src/index.ts', 'src/scroll-edge.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: false,
  minify: true,
  target: 'es2020',
  external: ['react', 'react-dom'],
  treeshake: true,
  loader: { '.css': 'text' },
  esbuildPlugins: [shaderCompactPlugin],
  async onSuccess() {
    const entries = ['dist/index.js', 'dist/index.cjs', 'dist/scroll-edge.js', 'dist/scroll-edge.cjs']
    await Promise.all(
      entries.map(async (file) => {
        const source = await readFile(file, 'utf8')
        if (!/^\s*(['"])use client\1/.test(source)) {
          await writeFile(file, `'use client';\n${source}`)
        }
      })
    )
    const files = ['src/styles/glass.css', 'src/styles/scene.css', 'src/styles/scroll-edge.css']
    const styles = await Promise.all(files.map((file) => readFile(file, 'utf8')))
    if (styles.some((style) => /<\/style/i.test(style)))
      throw new Error('Static CSS must not contain an HTML style end tag')
    await mkdir('dist', { recursive: true })
    await writeFile('dist/styles.css', `${styles.join('\n')}\n`)
  },
})
