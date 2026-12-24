# Tools

Small browser tools, live at <https://laukondrup.github.io/tools/>. Inspired by
[simonw/tools](https://github.com/simonw/tools).

## Add a tool

1. Add one HTML file, such as `timer.html`. Use a folder with an `index.html`, such as
   `timer/index.html`, when it needs other files.
2. Give it a `<title>`, a `<meta name="description">` and, if you like, a `<link rel="icon">`.
3. Push to `main`.

It's live a minute or two later, listed first, with a preview picture.

## See the site locally

```sh
pnpm install
pnpm exec playwright install chromium
pnpm run preview   # http://localhost:4174
```
