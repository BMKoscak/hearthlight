#!/bin/sh
# Joins the source parts into the one module the page loads. No bundler needed.
cd "$(dirname "$0")" && cat src/b.js src/c.js src/e.js src/f.js src/g.js src/h.js src/d.js > game.js && cp src/a.html index.html && cp game.js /tmp/x.mjs && node --check /tmp/x.mjs && wc -c index.html game.js
