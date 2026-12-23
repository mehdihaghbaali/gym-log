"""Build both editions from src/.
  python3 src/build.py                 -> index.html (iPhone app)
  python3 src/build.py claude OUT.html -> the Claude tracker page
Bump VERSION in sw.js whenever index.html changes."""
import pathlib, sys
S = pathlib.Path(__file__).resolve().parent
read = lambda n: (S / n).read_text(encoding="utf-8")
mode = sys.argv[1] if len(sys.argv) > 1 else "pwa"
out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else S.parent / "index.html"

js = read("app.js")
for mark, name in (("PROGRAM", "program.js"), ("STORE", f"store.{mode}.js"), ("SYNC", "sync.js"), ("BOOT", f"boot.{mode}.js")):
    tag = f"/*@{mark}*/"
    assert js.count(tag) == 1, tag
    js = js.replace(tag, read(name))

base = "<style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0}img{max-width:100%}[hidden]{display:none!important}</style>"
fonts = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">'
head = '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
if mode == "pwa":
    head += ('<title>Gym Log</title>\n<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
             '<meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="Gym Log">'
             '<meta name="theme-color" content="#F1F3F2" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0F1312" media="(prefers-color-scheme: dark)">'
             '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">\n')
else:
    head += ('<title>German Volume Training</title>\n<meta name="claude:search" content="A workout planner and set tracker for a 54-session German Volume Training program with a custom leg day. Tap a set to log it and start the rest timer, follow a tempo pacer, see suggested loads, score each session against the training rules, and record body weight and measurements. Also known as a gym log or 10x10 tracker.">\n'
             '<meta name="claude:viewport-fit-sides" content="cover">\n')
out.write_text(head + base + "\n" + fonts + "\n<style>\n" + read("style.css") + "</style></head><body>\n" + read("body.html") + "<script>\n" + js + "\n</script>\n</body></html>\n", encoding="utf-8")
print(mode, out, out.stat().st_size)
