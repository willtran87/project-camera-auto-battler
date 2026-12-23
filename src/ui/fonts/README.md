# Barlow Semi Condensed Medium, with clear dots

`barlow-semi-condensed-latin-500-clear-dots.woff2` is `barlow-semi-condensed-latin-500-normal.woff2` from
`@fontsource/barlow-semi-condensed`, with one change: the letters `i` and `j` have no hinting instructions.
Those instructions pushed the dot onto the stem at 12.5 to 13.5 pixels on Windows, so "Rodrigo" read "Rodrlgo".
The shapes of the letters are the same. `tests/browser/fit.test.ts` checks the dot.

To make it again, with Python and `pip install fonttools brotli`:

```python
from fontTools.ttLib import TTFont
f = TTFont('node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-500-normal.woff2')
for c in 'ij':
    letter = f['glyf'][f.getBestCmap()[ord(c)]]
    letter.expand(f['glyf'])
    letter.removeHinting()
f.save('src/ui/fonts/barlow-semi-condensed-latin-500-clear-dots.woff2')
```

Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow), SIL Open Font License 1.1. The licence is in
`node_modules/@fontsource/barlow-semi-condensed/LICENSE`, and the build puts it next to the game.
