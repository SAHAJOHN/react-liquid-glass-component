# Phase 0 baseline

| Field | Value |
| --- | --- |
| Date | 2026-12-30 |
| Git HEAD | 27796da9100e7f6920048f649191d06c2f7038b1 |
| Measurement tree | Clean archive of Git HEAD |
| Measurement script | scripts/measure-lazy-split.mjs |
| esbuild version | 0.27.7 |

The measurement script ran in a clean archive of Git HEAD.
That tree held no uncommitted source edits.
Later phases can reproduce these numbers from a clean checkout of the same commit.
All bundle values are report-only.
No threshold or gate applies to these values.

## Commands

```
npm run build
node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/plan09-baseline-bundle.json
node scripts/measure-lazy-split.mjs --out <tmp>/plan09-baseline-split.json
npm test
```

The split measurement script exits 0 when measurement succeeds.
It exits nonzero only on tool errors.
It exits 0 at baseline even though the scene and container sets reach 3D modules.

## Test baseline

The full root suite ran in the clean HEAD archive.

| Measure | Value |
| --- | --- |
| Test files passed | 191 |
| Tests passed | 2586 |

## Bundle baseline

The dist bundle came from the clean HEAD build.
The comparison baseline version was 0.6.0.

| Measure | Baseline 0.6.0 | Current at HEAD |
| --- | --- | --- |
| Dist ESM gzip | 189467 | 226069 |
| Dist ESM raw | 618514 | 739428 |
| Consumer gzip | 187026 | 219921 |

The dist delta was 19.32 percent.
The consumer delta was 17.59 percent.
The consumer exports were LiquidGlass plus LiquidGlassScene plus ScrollEdge.

## Splitting-aware baseline

Each measurement bundled local source with esbuild splitting.
Static reachability followed only import-statement edges.
Dynamic chunks were every output outside the static reachable set.
React and React DOM stayed external.
Gzip used level 9 on each chunk.

| Measurement | Reachable gzip | Reachable raw | Dynamic gzip | Total gzip | 3D modules in reachable set |
| --- | --- | --- | --- | --- | --- |
| liquid-glass-eager | 16109 | 52261 | 183219 | 199328 | 0 |
| scene-2d-eager | 165429 | 563532 | 198 | 165627 | 7 |
| container-2d-eager | 172635 | 590155 | 0 | 172635 | 7 |
| scene-3d-module | 20166 | 62696 | 0 | 20166 | 7 |

## Entry definitions

| Measurement | Entry |
| --- | --- |
| liquid-glass-eager | The entry imports LiquidGlass from src/index.ts. It re-exports LiquidGlass. |
| scene-2d-eager | The entry imports createSceneRuntimeLoader from src/scene/scene-runtime-loader.ts. It also imports createSceneCompiler from src/scene/dom-scene.ts. It also imports createSceneRenderer from src/scene/renderer.ts. All three imports are static. |
| container-2d-eager | The entry imports createSceneCompiler from src/scene/dom-scene.ts. It also imports createSceneRenderer from src/scene/renderer.ts. It also imports createContainerCapture from src/container-capture.ts. All three imports are static. |
| scene-3d-module | The entry imports the namespace of src/scene/matrix4.ts. It imports the namespace of src/scene/transform3d.ts. It imports the namespace of src/scene/projected-plane-plan.ts. It imports the namespace of src/scene/projected-plane-cache.ts. It imports the namespace of src/scene/projected-plane-pass.ts. It imports the namespace of src/scene/plane-intersection.ts. It imports the namespace of src/scene/containing-block-3d.ts. It re-exports those namespaces. |

The scene-2d-eager entry represents a managed scene after its lazy scene runtime loads.
Its static set holds the loader plus the compiler and renderer chunks.
The container-2d-eager entry represents the container chunk group.
Its static set holds the compiler plus renderer plus container capture code.

## Chunks containing 3D modules

The scene-2d-eager reachable set held three chunks with 3D module inputs.

| Chunk | 3D module inputs |
| --- | --- |
| out/chunk-BJUYHFM7.js | src/scene/projected-plane-pass.ts |
| out/chunk-SL3SUBYR.js | src/scene/containing-block-3d.ts plus src/scene/plane-intersection.ts plus src/scene/projected-plane-cache.ts plus src/scene/transform3d.ts |
| out/chunk-UX3TOGFX.js | src/scene/matrix4.ts plus src/scene/projected-plane-plan.ts |

The container-2d-eager reachable set held one entry chunk.

| Chunk | 3D module inputs |
| --- | --- |
| out/stdin.js | src/scene/containing-block-3d.ts plus src/scene/matrix4.ts plus src/scene/plane-intersection.ts plus src/scene/projected-plane-cache.ts plus src/scene/projected-plane-pass.ts plus src/scene/projected-plane-plan.ts plus src/scene/transform3d.ts |

The scene-3d-module entry chunk held the same seven 3D modules.
That entry measured 20166 gzip bytes.
The seven modules alone give the size reference for a future separate 3D chunk.

## Baseline facts

A 2D only managed scene statically reaches all seven 3D modules before the split.
A 2D only container snapshot statically reaches all seven 3D modules before the split.
The standalone LiquidGlass eager set reaches no 3D module before the split.
The scene-2d-eager reachable gzip was 165429 bytes before the split.
The container-2d-eager reachable gzip was 172635 bytes before the split.
Later phases compare new reachable sets against these values.
