# ZanZarah Studio

For portable 1.7.2, run Studio.exe and select your game folder. In the source checkout run Studio.cmd with Node 22 on Windows. Set ZAN_GAME to the Steam game directory if needed. Studio reads installed game data and keeps edits in local browser storage. The optional stdio MCP server runs with node.exe IDE\\mcp.cjs from the folder opened by the tray menu (set ZAN_GAME first). Scripts export as opcode text. Game database files stay unchanged.

## Script explorer

Expand an NPC to see its events. Use Up and Down to move, Left and Right to fold or expand, and Enter to open. Search accepts words from the NPC name, UID and event together. A dot marks included scripts. Sort scripts beside Collapse all orders groups by display name, internal name, category or hexadecimal UID in either direction. Game order restores the database sequence. Events remain under their NPC in their original order.

## Window Designer

Open More actions → Window Designer. Select a control in the viewport or hierarchy. Edit its fields in Inspector. Add inserts into the nearest container. Use the arrows to reorder flow children. Drag the cyan corner to resize a control or drag a floating window to move it. Test runs an isolated copy. Esc stops the test or dismisses a menu.

Text fields suggest translation keys from the selected language and English. Action and onChange suggest existing handlers and visibility actions for named controls. Use @key in text, options or menu. Edit catalog opens a table tab for the preview locale. Add keys, edit translations and remove rows there. Apply or Ctrl+S updates the layout. Cancel discards the draft. In the Vite editor open Zanzarah Studio → Panels → Window Designer and double-click the catalog tab to maximize it. The preview locale is temporary. Set the window locale for export. Missing keys fall back through the language code and English to the key. Glyph coverage depends on the installed bitmap fonts and code page 1251 or 1252.

Fill list accepts one item per line with four fields separated by | in the order label, icon index, count and action. List data is stored in the layout. Use action on buttons and items, onChange for value or row changes. Supported actions include close, show:id, hide:id, toggle:id, set:id:10 and tab:id:0. Other names notify the host. For right-click menus enter equal-length menu labels and actions separated by |. Mask clips children to a rectangle or an ellipse with shape set to ellipse.

Use A/D or left/right to adjust a focused slider, W/S or up/down for a scrollbar. The other axis moves focus.

Export JSON saves a separate file. To deploy a window use Configs/ZanUI/Overview.json in a mod overriding the Modding Foundation layout. Keep a backup. The game opens this layout from Settings. For 640 × 480 game UI keep the window within those bounds.
## Tooltips

Set the optional `tooltip` field in Control or use a translation key like `@cameraHelp`. The UI Kit renderer wraps the text beside the pointer on the side with more room. Only visible controls respond inside a scrollRect. Dragging or opening a dropdown hides the hint. Keep text short for the 640 × 480 layout.


## UI Kit · Inline icons

See [Extensible sprite atlases](Merge.md#extensible-sprite-atlases) for UID ownership, frame mapping, merging and reorder tests.

Open More → Window Designer → Icons. Pick the base font used by the game label, then an atlas or All atlases. Search for a code such as {34}, a sheet name or an item in the game's language. Click a tile to copy the game code. The hover text shows the actual bitmap and scale. Close and reopen Icons after changing the deployed files.

For a Window Designer icon or item control use the sheet and zero-based index printed below the tile. For example, use sheet ITM000 and index 4 for the elf coin. The native game's brace syntax belongs in game strings. The UI Kit richText control uses its own square-bracket syntax.

### Native game labels

The first decimal digit selects a slot on the base font. The remaining one to three digits select a zero-based frame. Leading zeroes in the frame are optional. The game rendered {34}, {304} and {3004} as the same coin. An ID is meaningful only on a font with the corresponding slot. Do not remove zeroes from the slot itself.

| Base font | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FNT000 | — | FSP000 | ITM000 | CLS000 | — | LOG000 | CLS001 |
| FNT001 | INF000 | — | — | — | — | — | — |
| FNT002 | INF000 | FSP000 | ITM000 | CLS000 | CLS001 | — | — |
| FNT003 | — | FSP000 | ITM000 | — | — | LOG000 | CLS001 |

Dashes include font links and absent slots. FNT004 has no registered icon sheets. The table uses logical font names, including on localized installations. The original executable registers alternatives at 0x43661B–0x43687C. Compare the independent [zzio preload table](https://github.com/Helco/zzio/blob/16a1aa90e818e8b568727f7480d5835c22b5ad35/zzre/assets/UIPreloadAsset.cs).

| Sheet | Original frames | Contents |
| --- | --- | --- |
| INF000 | 0–19 | Status marks, arrows, effects and rating dots. The last marker is a one-pixel edge. |
| FSP000 | 0–19 | Orbs, arrows, spacer, kick and warning symbols |
| ITM000 | 0–83 | Inventory pictures. The active game database supplies item names. Some slots have no item. |
| CLS000 | 0–14 | Square spell classes, including empty and extra slots |
| CLS001 | 0–14 | Round spell classes, including empty and extra slots |
| LOG000 | 0–1 | Funatics and THQ |

The viewer reads Resources/Bitmaps first, then the matching directory inside DATA_0.PAK. It uses frame end markers in the top row. It checks both source and output hashes and dimensions in ZUI2.json before using an upscale. A mismatched atlas falls back as a whole. A larger inventory sheet can include new items. Never assume that index 83 is the last one.

### Verified in a private game session

The test redirected the Campaign button to the original credits screen and changed only the two test labels in a private copy. The title rendered {100} heart, {101} star, {104} green sparkles, {105} arrow, {1017} filled and {1018} empty dot. The body rendered {205} and {217} warning symbols, {300} potion, {304} coin, {306} crystal, {6000} Funatics, {6001} THQ and {701} through {706} round class icons. These examples were rendered by the game. Other frames in the browser are atlas previews.

The executable also builds item codes with {3%d} and class codes with {4%02d} and {5%02d}. Those are construction templates. Copy the completed numeric code. A tab such as {t090}, a formatted span such as {4*Text} and the credits line break ~ are separate commands.
