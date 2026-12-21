# Figma plugin pitfalls and setup

## Running the scripts
`scripts/` holds tested code for `use_figma`. There are no imports: send one code string made of `const CFG={...};` + `lib.js` + one step file. Console screens add `admin.js` after `lib.js`. `audit.js` and `previews.js` stand alone (CFG + the file). Read the file and send it as written; change CFG, not the code. If you fix a bug in a script, save the fix in the file.

`components.js` needs `CFG.googleSvg` and `CFG.appleSvg`: the contents of `assets/google-g.svg` and `assets/apple.svg`.

## Setup
- The Figma MCP server must be connected and signed in; writing needs edit access and a paid plan seat for reliable use. Check `whoami`.
- Load the server's `figma-use` skill before `use_figma`, and pass it in `skillNames`.
- Two variable modes (light and dark) are not available on the free plan.
- Read calls are rate limited. Take screenshots inside `use_figma` with `node.screenshot({scale})`, at most 5 per call. Check the current limits in Figma's documentation rather than assuming.

## Known traps (each one has caused broken screens)
| Trap | Do this |
|---|---|
| Auto layout set after `resize` makes the frame collapse to its content | Create screens with `screen()` in lib.js |
| Bound paint renders black | Give it the variable's resolved colour as the base (`paint()`) |
| Switching mode leaves old colours | Run `refresh()` on the copy |
| Paint opacity lost when a bound paint is re-applied | Put transparency in the variable (`bg/scrim`), not the paint |
| `FILL`, `HUG` or `ABSOLUTE` throws | Only valid inside an auto layout parent; append first, then set |
| Cannot add or remove children inside an instance | Use component properties, or detach first |
| `textStyleId` or page access throws | Use the `Async` methods; `await page.loadAsync()` |
| Loading every page at once fails on big files | Load one page at a time |
| A failed step leaves half the changes | Only uncaught errors roll back; check after a `try/catch` |
| Frames moved between sections overlap | Run `generate.js` with `action:'layout'`, then audit |
| Text is set without its font loaded | Load the font of each text node before changing `characters` |
| Theme copies and framed screens drift from the source | Regenerate them; never edit by hand |

## Image uploads
`use_figma` cannot fetch images. Use `upload_assets` (POST the bytes to the URL it returns, with `nodeIds` to fill an existing shape) or `generate_image`, which spends AI credits.
