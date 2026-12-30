# Phase 0 release 0.7.0 readiness audit

Date: 2026-12-30
Status: locally verified; all external release gates remain closed awaiting explicit user orders

## Plan status

| Plan | Local status | Evidence |
| --- | --- | --- |
| 10 | implemented | decisions.md; 7-probe matrix and CI workflows locally validated |
| 11 | implemented | decisions.md; 3D coverage 135 checks |
| 12 | implemented | decisions.md; plane slicing probes and budgets |
| 13 | gate rejected | decisions.md; native 3D glass pane fallback preserved |
| 14 | implemented | decisions.md; Firefox CSS coverage parity 157 checks |
| 15 | verified existing shared renderer | decisions.md; media-optics-sharing probe |
| 16 | implemented | decisions.md; standalone runtime lazy chunk |
| 17 | implemented | decisions.md; extended CSS coverage probe 157/155/157 |

## Readiness rows

| Gate | Expected | Result |
| --- | --- | --- |
| Root tests | all pass | PASS, 194 files and 2,812 tests |
| Typecheck and lint | pass | PASS |
| Root build and dist contract | pass | PASS |
| `npm pack --dry-run` | allowed file list only, version 0.6.0 | PASS, 34 files, zero runtime dependencies |
| Web lint | pass | PASS with existing image warning |
| Web webpack build | pass | PASS with `.next-final` removed and tsconfig restored |
| Browser matrices | all probes green | PASS Chromium 135/157/32/82/12/5/57, WebKit 135/155/32/82/12/14/58, Firefox 135/157/32/82/12/14/58 |
| Standalone contained scroll | 12 checks | PASS |
| CI workflow YAML | parse and no publish/deploy credential steps | PASS locally; no GitHub-hosted run yet |
| Package version | remains 0.6.0 until explicit bump order | PASS |
| Real iPhone checklist | physical device required | PARTIAL: automatic checks pass on iPhone Chrome iOS 27.2.1; manual items and Safari Unverified |
| Hosted CI | requires explicit push order | OPEN |
| Bump 0.7.0, publish, demo deploy, tag | each requires explicit user order | OPEN by policy |

## Recommendation

Local feature and verification work is complete. Release actions must stop at
explicit user gates: commit or push, hosted CI, version bump, npm publish and
demo deploy. No repository artifact or external action was created in this
audit.
