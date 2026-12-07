# Looma logo: "Cairn" (Concept 4)

Three smooth stones balanced on each other, so accounts, cards and savings stack into one steady whole.

## Files

| File | Use |
|---|---|
| `looma-cairn-symbol.svg` | Symbol in sage, transparent, 512 square |
| `looma-cairn-symbol-ink.svg` / `looma-cairn-symbol-white.svg` | One-colour symbol |
| `looma-cairn-favicon.svg` | Drawn for 16 px: stones 3, 4 and 5 px tall, 1 px gaps, no tilt. Switches to `#8DB8A9` when the browser is in dark mode |
| `favicon.ico` | 16/32/48 fallback |
| `looma-cairn-icon.svg` / `looma-cairn-icon-dark.svg` | App icon on a rounded tile (light and dark) |
| `looma-cairn-icon-192.png` / `looma-cairn-icon-512.png` | PNG exports of the app icon |
| `looma-cairn-maskable.svg` + `looma-cairn-maskable-192/512.png` | Full-bleed maskable PWA icon, symbol inside the central 70% |
| `looma-cairn-apple-touch-icon.svg` + `apple-touch-icon.png` | 180 × 180, square, opaque |
| `looma-cairn-lockup-light.svg` / `looma-cairn-lockup-dark.svg` | Horizontal symbol + wordmark; the bottom stone rests on the wordmark's baseline |
| `looma-cairn-lockup-ink.svg` / `looma-cairn-lockup-white.svg` | One-colour lockups |

The wordmark is Figtree Medium, lowercase, tracking −1%, outlined to paths.

## HTML head

```html
<link rel="icon" href="/looma-cairn-favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#F6F5F1" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141617" media="(prefers-color-scheme: dark)">
```

## manifest.webmanifest

```json
"icons": [
  { "src": "/looma-cairn-icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
  { "src": "/looma-cairn-icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
  { "src": "/looma-cairn-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
  { "src": "/looma-cairn-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
]
```

## Colours

Sage `#5E8C7E` · Soft sage `#E3EEEA` · Off-white `#F6F5F1` · Ink `#2F3437` · Dark `#141617` / `#8DB8A9`

## Clear space and minimum size

- Keep clear space of at least the height of the top stone on every side of the lockup.
- Use the favicon file below 24 px. Don't set the lockup narrower than 96 px.
