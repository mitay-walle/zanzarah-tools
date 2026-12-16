# ZanZarah Studio

For portable 1.7.2, run Studio.exe and select your game folder. In the source checkout run Studio.cmd with Node 22 on Windows. Set ZAN_GAME to the Steam game directory if needed. Studio reads installed game data and keeps edits in local browser storage. The optional stdio MCP server runs with node.exe IDE\\mcp.cjs from the folder opened by the tray menu (set ZAN_GAME first). Scripts export as opcode text. Game database files stay unchanged.

## Script explorer

Expand an NPC to see its events. Use Up and Down to move, Left and Right to fold or expand, and Enter to open. Search accepts words from the NPC name, UID and event together. A dot marks included scripts. Sort scripts beside Collapse all orders groups by display name, internal name, category or hexadecimal UID in either direction. Game order restores the database sequence. Events remain under their NPC in their original order.

## Window Designer

Open More actions → Window Designer. Select a control in the viewport or hierarchy. Edit its fields in Inspector. Add inserts into the nearest container. Use the arrows to reorder flow children. Drag the cyan corner to resize a control or drag a floating window to move it. Test runs an isolated copy. Esc stops the test or dismisses a menu.

Text fields suggest translation keys from the selected language and English. Action and onChange suggest existing handlers and visibility actions for named controls. Use @key in text, options or menu. Edit catalog opens a table tab for the preview locale. Add keys, edit translations and remove rows there. Apply or Ctrl+S updates the layout. Cancel discards the draft. In the Vite editor open Zanzarah Studio → Panels → Window Designer and double-click the catalog tab to maximize it. The preview locale is temporary. Set the window locale for export. Missing keys fall back through the language code and English to the key. Glyph coverage depends on the installed bitmap fonts and code page 1251 or 1252.

Fill list accepts one item per line with four fields separated by | in the order label, icon index, count and action. List data is stored in the layout. Use action on buttons and items, onChange for value or row changes. Supported actions include close, show:id, hide:id, toggle:id, set:id:10 and tab:id:0. Other names notify the host. For right-click menus enter equal-length menu labels and actions separated by |. Mask clips children to a rectangle or an ellipse with shape set to ellipse.

Use A/D or left/right to adjust a focused slider, W/S or up/down for a scrollbar. The other axis moves focus.

Export JSON saves a separate file. To deploy a window use Configs/ZanUI/Overview.json in a mod overriding the Modding Tools layout. Keep a backup. The game opens this layout from Settings. For 640 × 480 game UI keep the window within those bounds.
## Tooltips

Set the optional `tooltip` field in Control or use a translation key like `@cameraHelp`. The UI Kit renderer wraps the text beside the pointer on the side with more room. Only visible controls respond inside a scrollRect. Dragging or opening a dropdown hides the hint. Keep text short for the 640 × 480 layout.

