# Phase 0 baseline and subset decision

Selected bounded 2D subset: built-in alphabetic and Roman list marker counters
with values bounded to 1..10000 (alphabetic) and 1..3999 (Roman); dotted,
dashed and wavy text decorations with existing explicit thickness/offset/skip-ink
constraints; and border-image `round`/`space` repeat modes with existing tile
budget and source/width/slice validation. Rejected custom counters, external
marker images, rich inline text, complex masks, URL images and any 3D context
paint. Existing fallback strings and supported pixels are preserved.
