# Phase 0 marker metrics baseline

| Engine | marker width | marker height | font size | line box top offset | line box height | computed line height |
| --- | --- | --- | --- | --- | --- | --- |
| Chromium | 7px | 18px | 16px | 0px | 18px | normal |
| WebKit | 7px | 18px | 16px | 0px | 18px | normal |
| Firefox | 15.3667px | 19.2px | 16px | 3.6px | 16px | normal |

The synthetic marker used engine marker width and line rect center directly, so
the Firefox disc landed outside the Chromium pixel assertion. Decision: stable
font-derived marker geometry with a pure model; keep the existing assertion.
