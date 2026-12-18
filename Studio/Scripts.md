# Native script mods

See [Vortex mod conflicts](Merge.md) for deployment and read-only inspection.

For independent subscriptions to item use and NPC interaction, follow [Native event mods](Events.md). Install each source through Vortex. Existing version 1 script projects still use the original single-project command.

Extract Studio.exe and the runtime folder together outside the game.
Run Studio.exe and select the game folder, or set ZAN_GAME before launch.
Studio runs directly from the extracted directory. The tray icon reopens
the editor, shows the application files or stops Studio. Running Studio again for the same game
reuses its tray icon. Closing the last editor tab stops Studio after five seconds. In a writable directory the launcher
saves last-launch.json and startup errors beside Studio.exe.
Source checkouts use Node.js 22 and npm.

Profiler opens a live process monitor. Pause stops polling. Export saves the
last 2,000 lines to a local file.

## Workspace and completion

Click the Studio logo to open the 3D workspace. The first visit loads the 3D editor and indexes
game assets. Use Script IDE to return. Select an NPC spawn before switching
to open its first event. The event selector lists existing nonempty slots.
Click **Local mod** beside Script IDE to create or open a saved mod.
Scripts, Database, Scenes and Window Designer share this selection.
Save a scene with Ctrl+S or download a separate copy with Export SCN.
Opening a folder or archive for reference keeps the active mod selected.

Press Ctrl+Space or type a dot. Suggestions depend on the argument. For
example, say offers translated dialogue, goto offers labels,
lookAtTrigger.-1. lists current scene triggers, changeWaypoint filters to
waypoints, and deployNpcAtTrigger offers NPCs after the trigger number.
The designer suggests @keys from the current translation catalog and English,
and actions from the current controls. Native dialogue uses table 06 IDs.

Right-click a command or argument and choose Change for manual completion.
Alt+Enter or Ctrl+. opens Quick Fix when a specific correction is available.
F1 opens command documentation. F8 diagnostics link to the command API and related lines.
Enter replaces the current token. Escape dismisses the list. Ctrl+Z undoes the edit.
Type part of a translated line to search. Hover the inserted text for the dialogue ID.
Repeated translations carry a number to distinguish them. Existing dialogue only
is supported. The script editor does not write new strings to table 06.

The explorer reads names from table 02 and keeps internal codes searchable.
Badges use known Init model families or NPC behaviour. Unknown or mixed models
can retain a generic icon. Diagnostics stay open below the cursor explanation.

Command view displays known enum values by name. playAnimation.Talk0.-1
exports as A.13.-1. Unknown numeric values stay numeric. Click Opcodes or Commands beside the script title to switch views.
Hold F4 while editing to preview the other view. Release it to restore the editor, selection and undo history. Mappings use the zzio AnimationType and CardType
definitions and zzre NPCScript and DialogScript dispatchers.

In the Vite editor mount the game and use Panels → Script IDE
or open Data/_fb0x04.fbs or Data/_fb0x05.fbs.

Select a script, browse commands and press Ctrl+Space for completion. Save script and Ctrl+S both save the current script to the local project.
Later edits update it automatically. More actions → Remove script from project
excludes it from the build and keeps the editor draft. Choose More actions → Save project source for a portable .zan.json project.
Open mod loads that source. Validate checks the project locally without launching the game.
In the standalone Studio window, Database → Save (Ctrl+S) stages installed-game
edits in the same project as Scripts. The same browser profile and game folder remember the active mod.
Use Save project source for a backup or to move between browsers.
Open mod restores that source into the selected mod.
The local Global Mod campaign uses its own source files and compiler.

Select Finalize mod at the top right and enter a unique lowercase mod ID. Build mod ZIP creates one .zan.json containing saved changes from this project. The tree groups fields and events by their original file. Studio never includes the tables themselves. Reload Studio after changing deployed mods.

Saved scenes and optional resources under Resources/Worlds, Resources/Textures or Resources/Audio must round-trip through the shared compiler. Supported edits include triggers, static model fields, uncompressed BMP or DDS pixels and WAV clips. Unsupported changes stop the build. Window layouts stay in the project backup.

The game executes its own opcodes on item use or NPC Trigger, Init, Update,
Defeated and Victorious events. Vortex passes source JSON to Foundation at deployment. Use existing
nonempty script slots and dot-separated arguments. Lines starting with // are
comments. View opcodes switches between command names and compact instructions.
A version 1 project has a scripts array. Each entry contains an id
(table-hexUID-cell), source and an optional expected original opcode string
with LF newlines. Keep expected to detect conflicting edits. Checks use
observed event signatures and dialogue and label references. They cannot
prove game logic or all parameter ranges correct.

## Test mod

Choose More actions → Load sample mod, then Finalize mod → Build mod ZIP. Healing.zan.json changes modifyWizform.0.20
to modifyWizform.0.50 on 23173793 and 50 to 100 on 99D2B4A3.
Install the resulting ZIP into an isolated Vortex profile, enable and deploy
with the game closed. Use each healing item on a fairy missing more than
100 health. Compare the health increase with the unmodified game. Disable
the test mod, deploy again and restart to restore the previous table.

Vortex combines independent fields during deployment. Two edits to the same event use Vortex priority. See [Merge mods](Merge.md). Studio Portable's command-line builder packages a single authored source with the same merge format.

## Build from the installed Modding Foundation folder

From System/ZanScripts run this with Node.js and a new output path.

    node build.cjs Healing.zan.json "%USERPROFILE%\Downloads\Healing.zip"

The CLI reads the adjacent game installation or ZAN_GAME. It refuses to overwrite
existing output. The Studio MCP tool validate_script_mod accepts the project
as a JSON string in source and reports changed paths and byte counts in memory.
Run node IDE/native.test.cjs from the Studio directory on the original test base.

## Following commands in Scripts

Red counts on Script IDE and Scripts include errors across all loaded scripts and local edits, even when the tree is filtered. Click the count beside Scripts to jump to the next error. NPC rows total their events. Warnings stay in the diagnostics list.

Focus the code editor or use its context menu.

| Shortcut | Action |
| --- | --- |
| F12 | Follow a label from a choice or jump. On fight, open the NPC outcome script. If both exist, choose Defeated or Victorious. |
| Alt+Left | Return to the previous script and cursor position. |
| Ctrl+Alt+End | Refresh recent commands from System/ZanCommands.log and jump to the latest. |
| Ctrl+Alt+Left / Right | Step backward or forward through the snapshot in execution order, across actors. |
| F8 / Shift+F8 | Next / previous script diagnostic. |
| Ctrl+Alt+F8 | Show the latest game crash with matching Vortex context and up to five recorded steps. |

A source link shows a possible path. Executed steps can interleave unrelated NPCs. The snapshot reads the last 256 KiB. Commands shared by several scripts, changed drafts and unknown hashes stay in the status bar without selecting a guessed location. Ctrl+Alt+F8 matches the crash timestamp and trace hash to the local Vortex journal. Read-only code blocks use the script editor's syntax colors and deployed line numbers. Switch between Readable (names), Numeric (command names with numeric arguments) and Opcodes (compact commands). This affects only the report. Earlier crashes can lack command history. Vortex Technical details keeps the original stack.

## NPC duels and retreat

`fight.23.SingleOpponent` compiles to `*.23.0`. The encounterType argument selects one opponent (0) or MultipleOpponents (1) with eligible nearby NPCs. Existing undocumented -1 values remain numeric. Arena 23 has an escape light (scene trigger 45). Check reachability in play.

Arena -1 selects from a pool based on the primary NPC's first fairy. Hover the arena to see candidate IDs. ✓ indicates an exit, × no exit, and ? missing or unreadable data. Studio uses a literal slot-zero assignment in Init. Conditional or changing decks may require checking every level band. For the Tiralin goblin, level 5 gives 220, 223 or 229 in single mode. All three lack exits in the tested Steam install.

### ZZ001 · NPC retreat may crash

A dialogue fight at a normal NPC start point (type 3) can reach the retreat camera without a world attack trigger. On Steam 743506, stepping into the arena's escape light with world trigger -1 can crash the game. Choose an arena without Escape (45). The second fight argument controls opponent count only.

Studio marks the fight line as an error for a known type 3 placement and a warning for unknown or attack-only placements. A type 8 placement alone does not establish safety. Reload Scripts after deploying scenes or mods. Inspect the selected arena and script before testing on a disposable save. Validation checks script projects against deployed scenes. External archives and direct Vortex imports bypass Studio.

Keep the decision to remove an NPC in its own script. Defeated runs when the NPC loses. Retreat is a separate path. Vortex 0.0.63 restores native behavior and records commands without intervening in the outcome. The earlier camera overrides could remove or preserve NPCs unexpectedly. Existing saves are left untouched.

The private regression case uses Endeva, Forest Owl D2600234, scene 2411 trigger 83, Trigger line 9. Normal conversation is the first choice. The second choice begins an intentionally unsafe duel. Never publish this fixture. Use Ctrl+Alt+F8 to inspect a captured crash, or open Game Logs in Vortex.

## Reviewing a script patch

Use Open mod for a version 1 database patch containing NPC or item script changes.
The funnel switches between all entries and changes in the active mod.
In Scripts it shows included events. Database includes affected records.
In Assets it shows saved scenes. Window Designer compares widgets with the sample.
An imported ZZ001 error opens the affected event at the risky fight command.
Save project source preserves the patch and its dialogue rows. An additional
layout, scene or database edit makes this a Studio project backup.
Imported campaign sources retain their requirements and records in Save project source. Finalize mod blocks these imports to avoid bundling unrelated records.

## Studio 1.7.25 script explorer update

Group NPC scripts by scene and show item scripts and unplaced NPCs separately.
Create scripts in unused NPC and item events.
Sort by issue count and filter by clicking the error and warning totals.
Highlight diagnostic details and show navigation icons without an icon font.
Open event examples from F1 with numbered, highlighted code and links back to the editor.

Toggle the folder icon to group scripts by scene trigger references. Shared NPCs appear under each matching scene. Each event edits the same underlying record. Counts at the top count each script once. Click both issue totals to include either severity.

Use + to search for a free event by owner, UID, scene or event name. Ctrl+S saves to the active project. Build mod ZIP exports newly filled events as database changes with an empty expected value. Existing script edits keep their script IDs. New events use the same command context checks as existing events.

With the editor focused, press F1 or Ctrl+F1 for reference. Click the example title to visit its script and Alt+Left to return. Examples show installed code. A modified script may differ.

## Studio 1.7.25 ZIP review

Review scripts and database changes in a collapsible tree before ZIP export.
Compare highlighted lines, image previews and binary excerpts in Finalize mod.

Open Finalize mod in the header. Each data file groups edited fields and events. M marks modifications, + marks new scripts and a dot marks a file. Script and database comparisons use the saved base. File comparisons use available installed assets. Missing originals are marked explicitly. Binary previews show up to 512 bytes near the first difference. Files over 16 MiB show size only. Reopen the dialog to pick up project changes from another window.

Switch between unified and side-by-side diffs in Finalize mod and remember the choice. The first view defaults to unified below 540 px. Image previews stay side by side.

## Change colors

Blue marks current changes. Purple identifies other mods, even when they conflict with each other. Yellow marks overlap with this project on the same field or script event. Script warnings update while editing and on undo. Vortex still resolves deployment order.

## Fairy creation and encounters

In Database → Fairies choose New fairy, select an installed template, choose a model, enter a name and description and set the stats. Supply a square PNG or reuse the template portrait. The crop is centered. New records have independent text and portrait UIDs. The template supplies technical defaults and spell progression. Evolution starts disabled. Edit the pair of evolution fields and progression in the inspector. Save before placement.

Database → Fairy assignments shows the actual script rows for starters, NPC teams, random teams, merchants and lottery rewards. Edit the fairy, level, price or weight in the table. The source button opens the NPC record. Save with Ctrl+S. Changes to a shared NPC apply in all its scenes.

For a separate encounter, select NPC teams → + NPC. Studio creates a new database record from a simple wild NPC with no dialogue or other scripted events. Pick the fairy and level in the new row and save. In an open world choose Hierarchy → + → Add encounter. Choose the NPC by name and UID. By default the new sphere appears five units ahead of the camera. Move it with the position gizmo. Inspector edits its NPC, condition, chance, encounter group and radius. Save the scene to the same mod. Existing kind 8 triggers use the same inspector. The chance field is the raw scene percentage and may be ignored by some conditions. Internal encounter groups are game indices. Editing a sphere does not rewrite these groups or insert random branches into Init.

The three sc_3200 starter NPCs in Data/_fb0x05.fbs are f00a (155FC724), f01a (E132C324) and f02a (015ABF24). Starter changes both wizform in Init and givePlayerCards in Trigger. Use Nature, Water or Stone for compatible starting attacks. Check surrounding dialogue separately.

Simulate reads database Init branches or the trigger lottery. The 1000-roll view reports frequencies per slot or prize. Clover skips each blank ticket independently with probability 0.8. The simulation excludes combat, scene activation, separate Script IDE drafts and runtime-generated decks. Unsupported control flow stops the preview.

Finalize mod writes additions, changed fields and PNGs. Studio resolves @UID references using the Foundation planner. For numeric references an expected cardId check rejects a different allocation instead of granting another fairy. Build against the intended profile and revalidate after changing other fairy mods. Merchant references use UIDs. Keep your Studio project for subsequent edits.

## Scene objects

Open a world and use **Hierarchy → +** or **Create object** in the scene inspector. Search by object type. Choose a database record for an encounter, NPC or item, or a DFF for a static or FO model. A model needs an existing record in the same section as its template. Use **Copy selected object** to preserve the properties of a selected trigger or model. Review linked IDs after copying.

Aim the viewport center at the ground and choose **World surface**. If the ray misses, the editor uses the default position five units ahead. Adjust the selection with the movement gizmo and Inspector. For a pickup place the **Item** at its spawn point and a **Create items** zone where the player should activate it. Save the scene to the current mod. Review the added records in **Finalize mod**.

## Sound replacement

Select a WAV in the Asset Browser to check its waveform and duration. Edit it externally and keep its game-relative path beneath Resources/Audio. Select the folder containing Resources in **Finalize mod → Optional resources**. This replaces the whole sound. Press Play to audition the WAV. For a spatial source use **Hierarchy → + → 3D sound**, choose a mounted game sound, then adjust distance, volume and loop count. The outer ring shows maximum distance. Use the same menu for point lights and scene effects. Select a file-backed effect to see its static preview. Preview controls do not reproduce the game's audio mixing or lighting.

Select the scene root for environment audio, footstep sounds by texture, existing model behaviours and waypoint coordinates. Music shows the stored value. Waypoint links are read-only. Move dynamic model markers to update their position. Save and review in Finalize mod. These edits require Foundation 1.8.63 and Game Extension 0.0.103 or newer.
