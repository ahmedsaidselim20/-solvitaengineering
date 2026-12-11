#!/bin/sh
# Usage: sh tools/switch-domain.sh www.solvitaengineering.com   (add --dry to only list)
# Moves the site's public address (canonical, og tags, sitemap, robots) to a new domain.
# Leaves /img/cat/ links on vercel.app (they keep working and the photo bake uses them).
NEW="$1"; [ -z "$NEW" ] && { echo "usage: $0 host [--dry]"; exit 1; }
OLD="solvitaengineering.vercel.app"
for f in index.html sitemap.xml robots.txt README.md; do
  [ -f "$f" ] || continue
  if [ "$2" = "--dry" ]; then
    echo "$f: $(perl -ne 'while(/solvitaengineering\.vercel\.app(?!\\?\/img\\?\/cat)/g){$n++} END{print $n+0}' "$f") refs"
  else
    perl -pi -e 's/\Q'"$OLD"'\E(?!\\?\/img\\?\/cat)/'"$NEW"'/g' "$f"
  fi
done
