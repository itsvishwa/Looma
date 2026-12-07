# Looma logo: "Weave" (Concept 2)

Three upright (warp) threads and two crossing (weft) threads woven over and under, so separate accounts are held together in one cloth.

## Files

| File | Use |
|---|---|
| `looma-weave-symbol.svg` | Symbol in sage, transparent, 512 square |
| `looma-weave-symbol-ink.svg` / `looma-weave-symbol-white.svg` | One-colour symbol |
| `looma-weave-favicon.svg` | Drawn for 16 px: 2 px threads and 1 px gaps on whole pixels. Switches to `#8DB8A9` when the browser is in dark mode |
| `favicon.ico` | 16/32/48 fallback |
| `looma-weave-icon.svg` / `looma-weave-icon-dark.svg` | App icon on a rounded tile (light and dark) |
| `looma-weave-icon-192.png` / `looma-weave-icon-512.png` | PNG exports of the app icon |
| `looma-weave-maskable.svg` + `looma-weave-maskable-192/512.png` | Full-bleed maskable PWA icon, symbol inside the central 70% |
| `looma-weave-apple-touch-icon.svg` + `apple-touch-icon.png` | 180 × 180, square, opaque |
| `looma-weave-lockup-light.svg` / `looma-weave-lockup-dark.svg` | Horizontal symbol + wordmark |
| `looma-weave-lockup-ink.svg` / `looma-weave-lockup-white.svg` | One-colour lockups |

The wordmark is Figtree Medium, lowercase, tracking −1%, outlined to paths.

## HTML head

```html
<link rel="icon" href="/looma-weave-favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#F6F5F1" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141617" media="(prefers-color-scheme: dark)">
```

## manifest.webmanifest

```json
"icons": [
  { "src": "/looma-weave-icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
  { "src": "/looma-weave-icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
  { "src": "/looma-weave-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
  { "src": "/looma-weave-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
]
```

## Colours

Sage `#5E8C7E` · Soft sage `#E3EEEA` · Off-white `#F6F5F1` · Ink `#2F3437` · Dark `#141617` / `#8DB8A9`

## Clear space and minimum size

- Keep clear space of at least one thread's width on every side of the lockup.
- Use the favicon file below 24 px. Don't set the lockup narrower than 96 px.
