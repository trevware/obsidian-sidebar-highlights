# Changelog

All notable changes to the Sidebar Highlights and Tasks plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.11.0] - 2026-12-20

### Added
- **Move tasks to another note.** Right-click a task and choose **Move…** (or press **M**) to pick any note or heading: the task's own note comes first, then the rest. You can also drag a task onto a note in the sidebar. It lands with that note's own tasks, above its first heading, and takes its notes and subtasks along. **Move…** replaces **Move to heading**, and works on tasks selected from several notes at once. Keep in mind that a link to the task from another note (a block link) still points at the old note.

## [2.10.1] - 2026-12-20

### Fixed
- **Web addresses in a task's name are links.** A `#` inside one, like `…/loop/#id=…`, no longer shows as a tag, and clicking the address opens it in your browser.
- **Tags follow Obsidian's rule.** A tag starts after a space or at the start of a line, so `C#` and `issue#12` stay plain text. A comment with a link in it also no longer adds a stray tag to the Highlights tab's tag filter.
- **The Display menu keeps its size.** **Completed at the bottom** and **Reset to default** stay in the menu, dimmed when they don't apply, so the menu no longer grows and shrinks as you flip its toggles.

## [2.10.0] - 2026-12-20

### Added
- **New heading in a note's list.** Click **New heading** (the **H** button) at the bottom of a note's list, or press **⌘⇧N**, type a name and press ↵. The heading goes above the note's other headings and stays in the list while it's empty, ready for tasks, as headings do in Things.
- **Task notes edit like a note.** A task's notes, in its card and in quick add, use Obsidian's own editor. Bullets, highlights and links show as you type, `[[` suggests notes, and your hotkeys like ⌘B and ⌘I work. Escape or ⌘↵ saves, and so does clicking away.

### Changed
- **Notes show as an icon.** A task with notes gets a small icon at the end of its line, the way Things marks one, so notes no longer add lines under every task. Turn on **Display → Show notes under tasks** to see them in the list again.
- **A note's list shows its completed tasks**, after the open ones. Turn off **Display → Show completed** to hide them.
- Note that lists you'd set up under **Display** pick up both new defaults once. Their grouping and sorting stay as you left them.

### Fixed
- **Renaming a heading keeps its look.** The name you're typing is the heading's own size and weight.

## [2.9.1] - 2026-11-07

### Fixed
- **Chinese times with a colon read correctly.** `下午3:30` in quick add is now 15:30, and the 3:30 no longer stays in the task's name.

## [2.9.0] - 2026-11-07

### Added
- **The Tasks tab is in Chinese when Obsidian is.** Set Obsidian to Chinese and everything in the Tasks tab follows: the lists, menus, quick add, search, notices and keyboard shortcuts. Dates read the Chinese way too, like 11月7日 星期六.
- **Quick add understands Chinese dates, times and priorities.** Type `明天下午3点给妈妈打电话 p2` and the task is due tomorrow at 15:00 with priority 2, no spaces needed. Days like 周五, 下周三, 3天后, 月底 and 11月3日 work, and so do times like 晚上8点半 or just 明天晚上, and priorities like 高优先级. The date picker reads them too, whatever language Obsidian is in.
- **Quick add reads more kinds of dates, in English and Chinese.** `someday` (某天) puts a task two months out, `mid jan` (1月中旬) lands on the 15th, with `early` and `late` (上旬, 下旬) on the 5th and 25th, and slash dates like `1/27` work. A slash date that could go either way, like `3/4`, follows your due date format. English also picks up `end of month`, `next weekend`, `next workday`, `+5 days` and parts of the day like `tomorrow morning` or `fri evening`.

## [2.8.0] - 2026-11-07

### Added
- **You can write a task's notes while you add it.** Quick add has a notes box under the task's name now. Click it or press ⇧↵, type what you'd put in the task's card, and press ⌘↵: the task lands with its notes tucked underneath, so there's no opening the card afterwards. Undo takes both away together.
- **You can hide the Markdown in quick add.** Turn off **Show Markdown in quick add** in Settings → Sidebar Highlights and Tasks → Tasks, and the panel drops the line it would write, for a smaller, quieter quick add.

### Fixed
- **This Note in the sidebar keeps up when the sidebar was closed.** Close the right sidebar, open another note, and open the sidebar again: the Tasks tab there now shows the note you're on.

## [2.7.0] - 2026-11-01

### Added
- **You can rename a heading right from the Tasks tab.** Right-click a heading (or press and hold on a phone), choose **Rename heading**, and type the new name where the old one was. Links to that heading in your other notes change to the new name too, and the notice tells you how many it updated.
- **Headings can change level.** **Change level** in the same menu lets you pick anything from Heading 1 to Heading 6. Smaller headings under it move by the same amount, so the section keeps its shape.
- **You can delete a heading two ways.** **Delete heading, keep tasks** takes out just the heading, and its tasks join the section above. **Delete heading and tasks** takes out the heading with everything under it. Either one can be undone from the notice or with ⌘Z.
- **The heading menu has a few handy extras.** **Add a task here** puts a task under it, **Open in note** jumps to it, and **Copy link** gives you a link to it to paste anywhere.

## [2.6.0] - 2026-11-01

### Changed
- **New note has a button and a panel of its own.** The **New note** button now sits at the bottom of the Tasks tab's sidebar, lined up with the buttons beside it. Click it (or use **New note** in ⌘K), type a name and press Enter, and the empty note opens with quick add ready for its first task.
- **You pick the folder.** A new note starts with no folder, instead of landing next to whatever note you were looking at. Click the folder chip in the panel, or type `/`, to choose one from a list you can search, and the line underneath shows exactly where the note will go. Quick add's **Create note** starts with no folder too. Type a name that's already taken and Enter opens that note instead.
- **Right-clicking a folder in the sidebar no longer offers New note.** The button covers it.

## [2.5.0] - 2026-11-01

### Added
- **You can start a new note right from the Tasks tab.** Click **New note** at the bottom of the sidebar, or find it in ⌘K, and give it a name. The empty note opens with quick add ready for its first task. It goes wherever Obsidian puts new notes (Settings → Files and links → Default location for new notes), or right-click a folder in the sidebar and choose **New note in** that folder to put it there.
- **Quick add can make the note too.** Type `/`, then a name no note has yet, and choose **Create note**. Your task goes straight into it.

### Changed
- **The note you're looking at stays in the sidebar**, even with nothing left to do in it, so it no longer disappears from under you when you tick off its last task.

## [2.4.1] - 2026-11-01

### Fixed
- **Tasks that start with `* [ ]` or `+ [ ]` now show up in the Tasks tab.** Before, only `- [ ]` counted. Checking one off, renaming it or giving it a date keeps the star or plus you wrote.

## [2.4.0] - 2026-10-31

### Added
- **You can give a note an icon in the Tasks tab.** Right-click a note in the sidebar, a note's group in All Open, or the title of a note's list (or press and hold on a phone) and choose **Choose icon…**. Browse by category, like Work, Home and Travel, or type to search every icon Obsidian has. The icon shows next to the note in the sidebar, beside its title, and in ⌘K and quick add, and **Remove icon** puts the page back. Icons are saved with your settings, so they follow a note you rename and show up on your other devices.

## [2.3.0] - 2026-10-31

### Added
- **You can move a heading and everything under it.** In a note's list in the Tasks tab, drag a heading's title above another heading, or to the bottom, and the note changes to match. Its tasks, its text and any smaller headings under it go along. Right-click a heading (or press and hold on a phone) and choose **Move heading** to pick the spot from a list. Undo puts it back.
- **Quick add can create a heading.** Type a heading the note doesn't have yet in the note picker, and it offers to create it at the top or the bottom of the note on the note button. Your task goes under it.
- **You can pin notes to the top of the Tasks tab's sidebar.** Right-click a note there (or press and hold on a phone) and choose **Pin**, or use **Pin this note** in ⌘K. Pinned notes get their own section above your folders and stay there even with nothing left to do. Your pins are saved with your settings, so they show up on your other devices too.
- **Pinned notes go in whatever order you like.** Drag them, or use **Move up** and **Move down** from the same menu.

### Fixed
- **⌘↵ works in quick add every time.** Once you'd closed anything in the Tasks tab with Esc, ⌘↵ stopped adding the task, and ⌘B and ⌘I stopped working in a task's notes.
- **Esc during a drag just cancels it.** Letting go of the mouse afterwards no longer selects the task you let go on.

## [2.2.0] - 2026-10-30

### Added
- **Tasks can have a time.** Write it right after the date, like `2026-10-30 15:00` or `2026-10-30 3pm`, or type `fri 3pm` in quick add. The time shows on the row, sorts the day, and turns red once it's gone by. Pick 24-hour or 12-hour under Settings → Sidebar Highlights and Tasks → Tasks → Time format (either one is read).
- **You can add, change or remove a time wherever you set a date.** Quick add's date chip, the task card and the date step in ⌘K each have Add time and Remove time. Moving a task to another day keeps its time.
- **Tasks with a time remind you.** While Obsidian is open, your computer shows a notification at the task's time, or a little before if you'd like (Settings → Reminders → When to remind me). Click it to jump to the task. On a phone or tablet the reminder shows inside Obsidian, and reminders you missed while Obsidian was closed show as soon as it's back. Test reminder checks that notifications get through.
- **Your tasks can live in your calendar, too.** Connect Google Calendar, Outlook, iCloud or another CalDAV calendar under Settings → Sidebar Highlights and Tasks → Calendar, and your dated tasks show up as events in a calendar of their own, with an alert at their time. Your phone reminds you even with Obsidian closed.
- **Calendar sync goes both ways.** Drag an event to another day and its task moves with it. Delete an event and the task's date is cleared, with a short note under the task saying why. Complete a task and its event goes. Calendar sync is part of Power-Up, the same subscription that runs Describe in Oriko; everything else in the plugin stays free.

### Changed
- **Capitalize tasks writes Title Case as you type.** With it on, every word you add or rename starts with a capital, except small words like a, the and to. Links, tags and code are left as written.

### Fixed
- **Tasks you add in Today are due today.** Quick add from the Today list fills in today's date, so the new task stays where you put it.

## [2.1.2] - 2026-10-28

### Changed
- **A task you tick moves on its own.** About half a second after the tick, it leaves the list, or joins the other completed tasks at the bottom when **Completed at the bottom** is on. Tick a few in a row and everything holds still until you pause, so the next task never slides out from under your pointer.
- **Show completed and Completed at the bottom are quicker and smoother.** Completed tasks fade in and out where they sit while the rest of the list closes up around them, and the switches in the Display menu slide across.

### Fixed
- **Long notes animate too.** A note with hundreds of tasks used to redraw in one jump when you showed completed tasks or ticked one. It now moves the same way a short list does.

## [2.1.1] - 2026-10-28

### Fixed
- **Obsidian's plugin review no longer counts network requests the plugin doesn't make.** Sidebar Highlights and Tasks never goes online, and now the review agrees.

## [2.1.0] - 2026-10-28

### Added
- **You can rename a task from its card.** Open the card and click or tap the task's name to edit it. ↵ or clicking away saves, and Esc puts it back. On a computer, **R** does the same from the list. A date or a link at the end of the line stays where it was.
- **You can add subtasks from a task's card.** **Add subtask** in the card (or **A**, or the right-click menu) opens a field right there in the card. Type a subtask, press ↵, and the field is ready for the next one. Dates and priorities work the way they do in quick add, and each subtask goes under the task, after its notes and any subtasks already there.
- **Tasks can start with a capital letter.** Turn on **Capitalize tasks** in Settings → Sidebar Highlights and Tasks → Tasks, and tasks you add or rename in the Tasks tab start with a capital. On a phone, the keyboard starts with a capital too.

### Fixed
- **An open card stays on its task when you add a task higher up in the same note.** The task you'd clicked or selected stays highlighted, too.
- **Messages and ⌘K results show a task's name without the ↗ link at the end of the line.**

## [2.0.0] - 2026-10-27

### Added
- **A new Tasks tab gathers every checkbox in your vault.** Open it with **Open tasks** from the ribbon or the command palette. Today, Upcoming, All Open, In Progress, Questions and Done sit down the left, along with every note that has open tasks, grouped by folder and listed under the note's own headings. Each task stays in the note where you wrote it, so ticking, dating or moving one changes that line and nothing else.
- **Quick add reads dates and priorities as you type.** Press **Q** or **+** and type it the way you'd say it: `Call the dentist fri p1` is due Friday with priority 1. Typing `/` picks another note or a heading. Otherwise the task goes to the note you're looking at, or to wherever you added the last one.
- **You can move tasks under another heading, or drag them where you want them.** **Move to heading** (press **M**, or find it in the right-click menu) lists the note's headings and can make a new one at the top or bottom of the note. Dragging reorders tasks within their note, and the heading a task will land under lights up as you go.
- **Click a task, then click it again, to open its card.** The notes written under the task are right there to edit, with its date, priority and status.
- **⌘K searches tasks, notes and commands, and ? lists every shortcut.** Any change can be undone from the message at the bottom, or with ⌘Z.
- **This Note follows whichever note you're reading.** **Open tasks in the sidebar** puts the Tasks tab in the right sidebar, where it starts on This Note.
- **Today counts the undated tasks in today's daily note**, and puts each day's most important task first.
- **Alternate checkboxes from themes like Minimal count as tasks**, each with its own icon. `- [>]`, `- [!]` and the rest show up in the Tasks tab under their own names.
- **The Tasks tab and the highlight cards work on your phone.** Press and hold a task or a highlight for the menu a right-click opens on a computer, which is also where you recolour a highlight on a phone.
- **Every setting turns up in Obsidian's settings search.** Type "status bar" or "backups" into the search box at the top of Settings and jump straight to it.

### Changed
- **Sidebar Highlights is now Sidebar Highlights and Tasks.** It's the same plugin with the same highlights and collections, and its settings now live under Settings → Sidebar Highlights and Tasks.
- **The new Tasks tab replaces the old one in the highlights sidebar.** The settings only the old tab used went with it, along with the task count in the status bar. **Due date format** and hiding Tasks plugin metadata stay, under Settings → Sidebar Highlights and Tasks → Tasks.
- **You'll need Obsidian 1.13 or later.** On an older Obsidian you stay on 1.43.0, and the update arrives once you update Obsidian.
- **The settings page is grouped the way Obsidian's own pages are.** Colors and Color names are now sections of their own, and a number outside its range shows a message under the field and isn't saved.
- **Deleting a collection and restoring a backup ask first, in an Obsidian dialog.** That includes **Restore latest**.
- **The Toggle command is now called Show or hide highlights.**
- **Group headings in the highlights sidebar show as written**, without the capitals.

## [1.43.0] - 2026-10-19

### Added
- **Highlights you colour in Obsidian now show that colour in the sidebar.** Obsidian 1.14 lets you colour a highlight from the formatting menu, or by starting it with a coloured circle. Each card now picks up that colour and matches the note in whatever theme you use. Recolour it in the note and the card follows. (The colour picker on the card is turned off for these, since the note decides the colour.)
- **The colour filter and Group by colour list Obsidian's colours with their circle.** That keeps Obsidian's blue apart from your own Blue in Settings → Sidebar Highlights, which is usually a different shade.
- **Coloured highlights inside tasks show their colour on the Tasks tab too.**

### Fixed
- **The coloured circle no longer shows up in a highlight's text.** Cards, search, A → Z sorting and copied highlights show just your words, the same as the note. Copying with the highlight syntax keeps the circle, so a pasted highlight keeps its colour.
- **Changing a highlight's colour in the note keeps it in its collections.** It holds on to its collections and its date, too.
- **Removing a coloured highlight from the sidebar takes the circle with it**, so you're left with plain text and no stray circle in the note.

## [1.42.0] - 2026-10-18

### Added
- **The status bar now counts your highlights and native comments.** It follows the sidebar tab you're on, after any search or filter: Current note counts the note you're in, All notes the whole vault, and Collections and Tasks count those instead. With the sidebar closed it sticks to the note you're in, and clicking it opens the sidebar. (Turn it off under Settings → Sidebar Highlights → Views.)

## [1.41.2] - 2026-10-04

### Fixed
- **Highlight cards have their colour stripe back.** Since Obsidian 1.14, the coloured edge down the left side of each card had disappeared, and hovering a card showed a square corner inside its rounded edge. Both look the way they used to.
- **Highlighted words in the Tasks tab and search matches show their yellow background again.** This one only affected the default theme, so if you use a theme like Minimal you may not have noticed it.

## [1.41.1] - 2026-10-04

### Fixed
- **A vault synced between two computers no longer collects conflicted copies of the plugin's data.** If you keep the same vault open on two machines at once (with Syncthing, for example), Sidebar Highlights now saves only when something worth keeping changes, like a new highlight, and leaves a change made on the other machine for that machine to save. The daily conflict files should stop turning up.
- **Highlights changed outside the editor show up straight away.** A note edited in another app, or updated by sync from another computer, now refreshes in the sidebar as soon as it changes on disk.
- **Highlights with the same wording keep their collections after the note is edited elsewhere.** Two identical highlights in one note could drop out of their collections once enough text was added above them in another app or on another computer. They now hold on to them.

## [1.41.0] - 2026-09-03

### Added
- **You can now group highlights by heading.** Pick Heading from the group menu and each highlight files under the heading it sits beneath, much like Kindle groups your notes by chapter. The groups run in the same order as the note, so reading down the sidebar is reading down the page, and anything above the first heading collects in a "No section" group at the top. In the Folder and All notes tabs each group carries the note's name in front, so two notes with an "Introduction" heading don't end up muddled together.

## [1.40.3] - 2026-08-30

### Fixed
- **Only one Highlights panel received live updates.** When more than one Highlights view existed in a session, whether a second pane, a pop-out window, or a view another plugin hosts inside its own layout, only the most recently created one kept updating. Every other open panel rendered once and then sat frozen, and closing the newest one stopped updates everywhere until the plugin was reloaded. Changing a panel's view mode forced a redraw and made the missing highlights appear, which is what made this look intermittent rather than consistent. Every open panel now updates together, a closed panel stops being tracked, and a panel sitting on Tasks or Collections no longer holds back another panel that is showing highlights.
- **"Go to collection" could act on a panel you were not looking at.** With two panels open, the command revealed one panel and switched a different one to the collection. It now navigates the panel it just revealed.

## [1.40.2] - 2026-08-25

### Fixed
- **Phantom highlights from `==` inside inline code containing backtick runs.** The inline-code exclusion paired backticks one at a time, so a double-backtick span (the standard way to show code containing a backtick) or any stray backtick shifted every computed code range on the line — `==` markers inside code then escaped the exclusion and paired into phantom highlights spanning prose. Inline code is now matched the way Obsidian renders it: a run of N backticks closes at the next run of exactly N.
- **Escaped highlight delimiters are honored.** `\==not a highlight\==` now stays literal, matching Obsidian's rendering. Task text gets the same treatment, where an escaped `=` is also now displayed without its backslash, as Obsidian displays it.

## [1.40.1] - 2026-08-25

### Fixed
- **Literal `==` in notes was misread as highlights.** The detector accepted `== spaced ==` as a highlight, and even paired two stray `==` markers from different parts of a note into one highlight spanning everything between them — none of which Obsidian actually renders. Highlight delimiters now must touch the text on both sides, the same flanking rule Obsidian applies to `==`, so literal `==` stays literal. Real highlights are unaffected, including multi-paragraph highlights. `%%` comments are intentionally unchanged, since Obsidian renders `%% spaced %%` comments just fine. Note: anything the old rule wrongly detected disappears from the sidebar on the next scan, along with any comments or collection membership attached to it.

## [1.40.0] - 2026-08-20

### Fixed
- **Adding an inline comment to a highlight with a custom color failed** with "Could not insert inline footnote." Since 1.17.0 the footnote manager identified HTML highlights by whether the highlight carried a color, a rule from when only HTML highlights could. A standard highlight that had been given a custom color was therefore routed to the HTML tag parser and never matched. It now keys off the detected highlight type, so colored highlights accept inline comments like any other.

### Changed
- **Release assets are now cryptographically attested.** Starting with this release, GitHub build provenance attestations are published for main.js, manifest.json, and styles.css, so you can verify the files you install were built from this repository's source.
- Timers and DOM element creation now go through Obsidian's window-scoped helpers, improving correctness when the sidebar lives in a popout window.
- A large internal cleanup pass driven by the community plugin review: fire-and-forget saves and refreshes are explicitly marked, UI callbacks that do async work are typed as such, and the remaining loosely typed internals were given real types. No behavior changes are intended from this pass.

## [1.39.1] - 2026-08-19

### Fixed
- Removed a leftover empty style element the plugin injected into the document head at startup. Custom colors and typography are applied through CSS variables, so the element never carried any styles and nothing changes visually. Injecting style elements is disallowed by Obsidian's plugin guidelines and was the one error failing this plugin's automated community review.

### Changed
- The author link in the plugin manifest now points to GitHub instead of LinkedIn, whose bot blocking made the community directory's link checker report the URL as unreachable.

## [1.39.0] - 2026-08-16

### Added
- **Current folder tab**: A new tab listing highlights and comments from every note in the folder of the note you're viewing, so a project's annotations can be reviewed together without adding anything to each one. The folder is always taken from the active note, so the tab follows you as you move around the vault. "Include notes in subfolders" in the overflow menu widens it to the whole tree, and the tab's tooltip names the folder currently in view. The tab is hidden by default. Enable it in Settings → Views.
- **Filter by color**: A Colors category in the filter menu listing the colors actually present in the current tab, with multiple selectable at once. Colors are labelled with your own names from Settings where you've set them, and highlights carrying colors from HTML or Highlightr are included alongside the built-in palette.
- **Filter by type**: A Type category in the filter menu with three choices: highlights and comments, highlights only, or comments only. Comments-only was not previously expressible.

### Changed
- **The native comments toolbar button has been removed.** What it did now lives in the filter menu under Type, which also offers the comments-only view the button could not reach. Your current setting carries over: if you had native comments hidden, the filter starts on "Highlights only".
- The filter menu's Clear now also clears color filters and resets the type filter, and the filter button's active state reflects both, so neither can narrow the list without showing that something is filtered.
- The filter menu now always opens. It previously refused, reporting no filters found, in vaults with no tags or collections, which also hid the new Type and Colors categories.

### Fixed
- **Toggle highlight comments could not be switched off.** In vaults where no highlight had a comment attached, the button turned on and stayed on, writing that state back to settings on every click.
- **The filter button was disabled in the Tasks tab**, making the Status and Due date filters unreachable from the tab they belong to. A regression from 1.36.0, when moving Revert highlight colors into the overflow menu shifted the positions the toolbar used to identify its buttons.
- **New collection was unclickable in the Collections overview**, leaving the collections grid with no way to create a collection. The same 1.36.0 shift; the button being kept enabled there was identified by position, and the position had moved.
- Navigating to a collection from the command palette marked the wrong tab active when any tab was hidden.
- Hiding the tab you were currently viewing left the sidebar showing a hidden view with no tab selected.

## [1.38.0] - 2026-08-15

### Added
- **Collapsible groups**: Group headers now fold their contents, in both the highlight tabs and the Tasks tab, with a rotating chevron showing the state. The current note tasks section at the top of the Tasks tab collapses too. Collapsed groups are remembered across reloads. Task sections keep collapsing independently, so expanding a group restores its sections to whatever state they were in.
- **Sort by source note and creation date**: Six new sort options — source note title, note creation date and highlight creation date, each in both directions. Sorting on the note title rather than the file path makes a list drawn from several notes readable, since folder structure no longer drives the order. Source-note and note-date sorting are available in every tab. Items with no timestamp sort last rather than appearing as the oldest.
- **Remove comments with highlight**: New setting, off by default, so removing a highlight also removes its comments and any footnote definitions left orphaned. With it on, the menu entry renames itself to "Remove highlight and comments" so it never understates what it deletes.
- **Squircle task checkboxes**: Task checkboxes and the Tasks tab icon now use a squircle outline.

### Fixed
- **Clicking a task or highlight no longer opens a duplicate tab**: A note already open in a left or right sidebar is now reused and focused, rather than being opened again in the main area. This applies to task text, highlight text, comments, and the filename shown on each card. A modifier-click still opens a new tab.
- **Reading View is centred on the target**: Clicking a highlight, comment or task now centres it in Reading View, matching Editing View, instead of pinning it to the top of the viewport.

## [1.37.0] - 2026-08-15

### Added
- **Additional task checkbox states**: `- [/]` in progress, `- [-]` cancelled, and `- [?]` question now appear in the Tasks tab alongside `- [ ]`, `- [x]` and the priority markers, each with its own icon. Previously any unrecognised state failed detection and the task was dropped from the sidebar entirely. Clicking a checkbox still completes it in one click; the new states are set from the task menu. Cancelled tasks are treated as resolved and hidden along with completed ones.
- **Copy format options**: The copy action now offers three formats — with syntax, plain text, or as a list. Plain text and list drop the `==` wrappers, which are redundant once the surrounding document is gone. Native comment markers and `^[footnotes]` are kept in every format so annotations stay distinguishable.
- **Copy visible results in the Tasks tab**: The same copy action is now available for tasks, honouring every active filter.
- **Hide Tasks plugin metadata**: New setting, on by default, that hides scheduling metadata added by the Tasks plugin (due and scheduled dates, recurrence, priority) from task text in the sidebar. Both the Dataview style (`[scheduled:: 2026-08-20]`) and the emoji style are recognised. Your notes are never modified, and custom inline fields are left alone.
- **Configurable backup retention**: The number of automatic backups to keep is now a setting rather than fixed at 20. Manual backups are still never deleted.

### Fixed
- **Highlights containing inline code**: `==text `code` text==` and custom patterns containing backticks or fenced code blocks are now detected. Exclusion previously discarded any highlight that overlapped a code range, which meant a highlight containing an inline code span disappeared from the sidebar entirely.
- **Highlight colors from Highlightr**: `<mark>` highlights now show their real colour instead of always rendering yellow, for both Highlightr's inline-style and CSS-class modes. Also fixes 8-digit hex colours (`#RRGGBBAA`), which were previously dropped from the sidebar altogether.
- **Reading View navigation**: Clicking a highlight, comment or task in the sidebar now scrolls Reading View to it, centred, matching the behaviour in Editing View. Previously it opened the file but never scrolled.
- **Task nesting when completed tasks are hidden**: A sub-task whose parent is hidden by the completed-task filter no longer appears nested under an unrelated task earlier in the file.
- **Backup location with a custom config folder**: Vaults that override the config folder (Settings → About → Override config folder) had backups written to a hardcoded `.obsidian` path instead of the folder in use. Backups left in the old location are recovered automatically on load.
- **Duplicate backups**: Identical backups are no longer written repeatedly. External sync could fire several times in a row and each firing wrote another copy of unchanged data.

### Changed
- The current note tasks section now uses the same heading style as the other group headings, without the surrounding card.
- The release workflow now runs on current action versions and Node 22.

## [1.36.0] - 2026-04-07

### Added
- **Follow editor scroll**: New toggle in the toolbar overflow menu — when enabled, the sidebar automatically centers and selects the highlight closest to your editor's visible area as you scroll. Smooth scrolling, doesn't fight you when you scroll the sidebar manually, and works even when the editor doesn't have focus.
- **Toolbar overflow menu**: Secondary actions (Follow editor scroll, Copy visible highlights, Revert highlight colors) are now grouped under a single vertical-ellipsis menu at the far right of the toolbar to reduce clutter.
- **Copy visible highlights**: New menu item that copies all currently-visible highlights to the clipboard in markdown format. Respects every active filter — search, tags, collections, native-comments toggle, minimum character count — so you get exactly what you see in the sidebar. Each highlight is formatted with its `==text==` or `%%comment%%` wrapper plus any attached `^[footnotes]`, separated by paragraph breaks.
- **Right-click context menu on highlights**: Right-click any highlight in the sidebar for three new actions:
  - **Remove highlight**: Strips the `==`/`%%`/HTML wrapper, keeps the inner text and any attached comments.
  - **Remove comments**: Keeps the highlight wrapper, strips trailing inline footnotes, standard footnote references, and any orphaned `[^N]:` definitions.
  - **Remove highlight and comments**: Strips both.

### Fixed
- **Code blocks inside callouts and blockquotes**: Fenced code blocks prefixed with `> ` (callouts, blockquotes) or leading whitespace (indented list items) are now correctly excluded from highlight detection. Previously, `==` operators inside DataviewJS or other code blocks nested in callouts would produce phantom highlights in the sidebar.
- **Nested image-in-link URLs**: `[![alt](image-url)](destination-url)` syntax is now matched as a single link range. Previously the regex only captured the inner image link, leaving destination URLs exposed — which caused phantom highlights when destination URLs contained `==` (e.g. base64-encoded WeChat-style query parameters).

## [1.35.2] - 2025-11-08

### Fixed
- **Collections and File Filtering Independence**: Collections now completely independent of file filtering
  - **View-level filtering**: File filters only affect Current Note and All Notes tabs
  - **Collections always visible**: Highlights in collections are ALWAYS visible regardless of source file filtering

### Added
- **Restoration Debug Logging**: Added comprehensive debug logging for backup restoration
  - Logs every step of the restoration process including file validation, highlight matching, and collection cleanup
  - Automatically writes detailed log file (`restore-log.txt`) on every restoration attempt
  - New "Activity log" setting with "Copy" button allows users to copy log to clipboard for troubleshooting
  - Privacy protections: text content, file paths, and collection names are redacted in logs
  - Helps diagnose restoration issues by showing exactly why highlights were recovered or orphaned

## [1.35.1] - 2025-11-07

### Fixed
- **Critical: Backup Restore Bug**: Fixed collections being restored as empty when restoring from backup
  - Orphan cleanup now happens AFTER file scanning instead of before
  - Ensures collections retain all highlights that still exist in markdown files
  - Prevents race condition where highlights map is empty during cleanup
- **Race Condition Protection**: Added mutex to prevent concurrent file scans
  - Multiple simultaneous scans could corrupt data or waste resources
  - Subsequent scan requests now skip if a scan is already in progress
  - Improves stability across plugin initialization, backup restore, and settings changes

## [1.35.0] - 2025-11-07

### Added
- **Backup Selector Modal**: Choose which backup to restore from a list of all available backups
  - Click to select a backup, then click "Restore" button
- **Backup Restore Options**: Includes "Restore latest" and "Choose" buttons
  - "Restore latest" - Quickly restore from the most recent backup
  - "Choose" button - Opens backup selector modal to choose from all backups

### Enhanced
- **Manual Backup Protection**: Manual backups are permanently preserved
  - Automatic backups are subject to 20-backup retention limit
  - Manual backups are never automatically removed

## [1.34.0] - 2025-11-07

### Added
- **New Filter Menu**: A redesign of filters dropdown with secondary panel expansion
  - Filters organized into expandable categories (Status, Due Date, Note Created, Tags, Collections)
  - Hover over category headers to reveal options in a secondary panel
  - Panel automatically positions left/right based on sidebar location
  - Applies to both Tasks and Highlights tabs
- **Note Creation Date Filters**: Filter tasks by the creation date of their containing notes
  - "Last 7 days" - Shows tasks from notes created in the last week
  - "Last 30 days" - Shows tasks from notes created in the last month
  - "Last year" - Shows tasks from notes created in the last year
- **File Filter Modal**: Complete redesign of file filtering system with include/exclude support
  - New unified modal for managing both included and excluded files/folders
  - Mode dropdown allows choosing "Include" or "Exclude" for each filter
  - Auto-add functionality when selecting from dropdown
  - Include filters override exclude filters for precise control

### Fixed
- **Callout Task Detection**: Fixed tasks in callouts not being detected in Tasks tab
  - Tasks with callout syntax (e.g., `> - [ ] task`, `>> - [ ] nested`) now properly detected
  - Callout prefix preserved when toggling task completion status
  - Support for all callout nesting levels
- **Orphaned Sub-tasks**: Fixed indented tasks without parent tasks being incorrectly nested
  - Sub-tasks with no parent above them are now treated as top-level tasks
  - Example: Tasks under headers that are indented but have no parent task
  - Prevents "Scheduled Report NTHs" scenario where indented tasks appear orphaned
- **Color Reset Scrolling**: Fixed color reset buttons in settings causing unwanted page scrolling
  - Reset buttons now update color pickers directly without re-rendering entire settings page
  - Maintains scroll position when resetting individual highlight colors
- **Long Highlights with Markdown Links**: Fixed highlights containing markdown links not being detected
  - Highlights can now contain embedded markdown links (e.g., `==text with [link](url) more text==`)
  - Original behavior preserved: highlights with delimiters in URLs still prevented (e.g., `[link](url/==test)`)
  - Improved delimiter-in-URL detection to only check delimiter positions, not entire highlight span
  - Fixes issue with long highlights (2000+ chars) containing multiple links

### Enhanced
- **Copy with Comments**: Copy button now includes associated footnotes/comments
  - Copied text includes inline footnotes in `^[content]` format
  - Works with all highlight types: regular highlights, HTML highlights
  - Native comments excluded from footnote duplication
  - Multiple comments copied in order as adjacent inline footnotes

## [1.33.0] - 2025-11-06

### Added
- **Task Sorting**: Added sorting options for tasks including Priority, A → Z, Z → A, Date (Earliest First), and Date (Latest First)
  - Sort controls available in the Tasks tab toolbar
  - Tasks without priority or dates appear at the end when sorting by those fields
- **Current Note Tasks Section**: Added dedicated section showing tasks from the active note at the top of the Tasks tab
  - Optional "Only display current note tasks" setting to focus exclusively on current note
  - Section respects all filters and sorting options
- **Sub-task Hierarchical Rendering**: Sub-tasks now render with their parent tasks
  - Sub-tasks with their own dates appear both under their parent and in their respective date groups
  - Standalone sub-tasks display parent task name with branch icon for context

### Enhanced
- **This Week Filter**: Renamed "Upcoming" filter to "This Week" for tasks due from Sunday to Saturday of the current week
- **Task Update Responsiveness**: Improved real-time updates when adding task notes (reduced delay from 1 second to 300ms)
- **Settings Clarity**: Updated "Show task context" to "Show task notes" and "Task date format" to "Due date format"
- **Display Mode Setting**: Display mode setting now dims when disabled for better visual feedback

### Fixed
- **Filter Button Persistence**: Fixed filter button active state to persist across tab switches and Obsidian restarts
- **Task Context Updates**: Fixed issue where task context lines weren't updating immediately in the sidebar

## [1.32.0] - 2025-11-05

### Added
- **Priority System**: Enhanced task prioritization with three priority levels
  - Priority 1 (High/Red): `- [!1]` - Highest priority tasks
  - Priority 2 (Medium/Yellow): `- [!2]` - Medium priority tasks
  - Priority 3 (Low/Blue): `- [!3]` - Low priority tasks
  - Priority markers color the checkbox for visual distinction
  - Quick priority menu accessible via flag button on tasks
- **Multi-Select Support**: Select multiple highlights with Cmd/Ctrl+Click for bulk operations
  - Add selected highlights to collections
- **Task Animation**: Added subtle flash animation when tasks move between groups
  - Provides visual feedback when changing task dates or priorities
  - Uses theme's hover color for consistency
- **Optimistic UI Updates**: Date changes now update instantly before file write
  - Immediate visual feedback when changing task dates
  - Tasks move to new date groups instantly
  - Automatically reverts if file update fails

### Enhanced
- **Date Grouping**: "End of This Week" now correctly picks Friday instead of Saturday
  - More accurate weekly planning and organization
- **Task Date Labels**: Changed terminology from "Task Date" to "Due Date"

### Fixed
- **Task Duplication**: Fixed visual duplication of tasks when grouping is enabled
  - Added render guard to prevent concurrent task rendering
  - Eliminated race condition causing duplicate DOM elements
  - Tasks now render once reliably regardless of grouping mode
- **Date Accumulation**: Fixed bug where changing task dates multiple times would sometimes accumulate date stamps
  - Example: `- [ ] 2025-11-06 2025-11-12 2025-11-05` now correctly becomes `- [ ] 2025-11-05`
  - Date parser now reads actual file content instead of modified task object
  - Properly removes old date before adding new date
- **Copy Button Alignment**: Fixed alignment of copy-to-clipboard button on highlight cards
  - Button now properly aligned with other action buttons
  - Consistent spacing and visual hierarchy
- **Double Bottom Border**: Removed duplicate bottom border line on task cards
  - Cleaner visual appearance in grouped task views
  - Consistent border styling across all task cards
- **Title Change Focus**: Fixed issue where changing file titles would break highlight focus navigation
  - Highlight focus now works correctly after file renames
  - Maintained proper reference tracking across title changes
- **Debug Output**: Removed debugging console output for cleaner production experience
  - Improved performance by removing unnecessary logging
  - Cleaner console for users and developers

## [1.31.0] - 2025-11-03

### Added
- **Smart Date Grouping**: Intelligent date-based grouping for tasks with contextual labels
  - First 7 days (Today through 6 days out): Individual day groups with descriptive names (Today, Tomorrow, Wednesday, etc.)
  - Rest of current month: Single group showing date range (e.g., "November 11-30")
  - Next 4 months: Month name groups (December, January, February, March)
  - Years thereafter: Year number groups (2026, 2027, etc.)
  - Always shows nearest dates first for better task prioritization
- **Task Text Highlighting**: Clicking a task from the sidebar now highlights the task text in the editor
  - Provides clear visual feedback of which task was clicked
  - Automatically selects task text (excluding checkbox) and scrolls into view

### Enhanced
- **Simplified Date Grouping**: Removed descending date order option (always shows soonest dates first)
  - "Due Date" grouping option replaces previous "Due date ↑" and "Due date ↓" options
  - Chronological ordering makes more sense for task management
- **Smart Date Badge Display**: Date badges now intelligently show/hide based on group type
  - Hidden for individual day groups (Today, Tuesday, etc.) where date is redundant
  - Shown for month/year groups (December, 2026) so users can see specific dates
  - Date badge format changed from "MMM DD" to "MM-DD" (e.g., "07-23")
- **Section Ordering**: Tasks without headers now appear first in each group
  - Makes it easier to find tasks that aren't organized under headers
  - Followed by alphabetically sorted header sections

### Fixed
- **Bulk Operations**: Fixed duplicate empty state messages when bulk deleting/adding files
  - Added 300ms debouncing to file create/delete/rename events
  - Prevents multiple simultaneous renders causing visual glitches
- **Exclusion Settings**: Fixed Tasks view not updating when removing directories from exclusion list
  - Sidebar now automatically refreshes when exclusion settings change
  - No manual reload required to see tasks from newly included folders
- **Header Changes**: Fixed task headers not updating when markdown headers are deleted or modified
  - Task change detection now includes header tracking
  - Sidebar automatically refreshes when headers above tasks change
- **Localization Loading**: Fixed translations not loading when plugin installed from release
  - Translations now bundled directly into main.js instead of separate files
  - Ensures consistent i18n behavior across all installations
- **Collections Empty State**: Fixed alignment of "No Collections" text
  - Now matches other empty state messages for visual consistency

## [1.3.0] - 2025-11-03

### Added
- **Tasks Tab** (NEW): Complete task management system integrated into the sidebar
  - **Note**: Tasks tab is hidden by default - enable it in Settings > Views > Show Tasks tab
  - Automatically scans vault for all tasks (`- [ ]` and `- [x]`)
  - Task context support showing indented content below tasks
  - Flag tasks for priority marking
  - Natural language date parsing for due dates (e.g., `📅 2024-11-15`, `due: tomorrow`)
  - Toggle completed task visibility in Settings
  - Dedicated task date format setting (YYYY-MM-DD, MM/DD/YYYY, etc.)
  - Click tasks to navigate to their location in files
  - Inline file name display with click-to-open
- **Task Grouping Options**: Multiple grouping modes for task organization
  - Group by Due Date (ascending/descending) with "Overdue", "Today", "Tomorrow" smart labels
  - Group by Filename for project-based organization
  - Automatic section grouping by markdown headers (when not grouping by date)
  - Overdue tasks automatically pinned at top when grouping by date
- **Task Filtering System**: Advanced filtering options for task management
  - Filter by completion status (Completed, Incomplete)
  - Filter by flagged tasks
  - Filter by due date (Overdue, Due Today, Upcoming, No Date)
  - Dynamic filter menu shows only relevant filters based on task data
- **Display Modes** (NEW): Save and restore display configurations
  - Save current display settings (visibility, timestamps, etc.) as named presets
  - Apply saved modes from settings or Command Palette
  - Update existing modes with current settings
  - Rename and delete display modes
  - Quick switching between different viewing preferences (e.g., "Reading Mode", "Full View")
- **Internationalization** (NEW): Full Chinese (Simplified) localization support
  - Complete translation of all UI elements, settings, and messages
  - Locale switching follows Obsidian's language setting
  - Framework in place for additional language support
  - Localized empty states, filter labels, and date formats
- **Task Highlight Rendering**: Tasks now properly render `==highlighted text==` with Obsidian's native highlight styling
  - Uses `span.cm-highlight` class matching editor appearance
  - Maintains theme color consistency between editor and sidebar
- **Intelligent Task Change Detection**: Sidebar now detects changes to task context (sub-bullets/comments below tasks)
  - Adding or editing indented lines below tasks triggers sidebar refresh
  - Compares full task blocks including context for accurate change detection
  - Cache system tracks task content per file for efficient comparison

### Enhanced
- **Natural Language Date Input**: Intelligent date picker with smart suggestions
  - Autocomplete suggestions: "today", "tomorrow", "next Monday", "in 2 weeks"
  - Relative date parsing: "+3d", "2w", "next Friday"
  - Calendar helper for picking specific dates
  - Update or remove existing task dates
  - Suggestion dropdown with keyboard navigation
- **Command Palette Integration**: Display modes accessible via command palette
  - Quick application of saved display configurations
  - Commands automatically created/removed when modes are added/deleted
  - Consistent command naming: "Apply display mode: [Mode Name]"
- **Optimized Task Updates**: Dramatically improved task update performance
  - Only re-scans modified files instead of entire vault
  - Incremental cache updates for changed tasks
  - 1-second debounce prevents excessive refreshes while typing
  - File-level change tracking with smart comparison logic
  - Smart change detection: only refreshes when task content actually changes
- **Streamlined Date Grouping**: Reduced visual clutter when grouping tasks by date
  - Removed markdown section headers in date grouping mode
  - Date badges hidden on individual tasks (redundant with group header)
  - Consistent spacing between date groups and tasks
  - Filenames displayed inline for better context
  - Progress circles show completion percentage per date group
- **Unified Empty States**: Consistent empty state design across tasks and highlights
  - Simplified layout with centered text
  - Localized for both English and Chinese
- **Settings Organization**: Improved settings layout with new sections
  - Display Modes section for managing saved configurations
  - Tasks section for task-specific settings
  - Views section for controlling tab visibility

### Fixed
- **Adjacent Comments Toggle**: Fixed bug where HTML comments were always treated as adjacent regardless of setting
  - Both native (`%% %%`) and HTML (`<!-- -->`) comments now respect the "Detect adjacent native comments" toggle
  - Setting now controls adjacency behavior for all comment types uniformly
- **Comment Focus Navigation**: Fixed navigation to adjacent comments from sidebar
  - All comment types now focusable: inline footnotes, standard footnotes, native comments, HTML comments, custom patterns
  - Proper selection and cursor positioning for each comment type
  - Distance-based matching prevents focusing wrong occurrence of duplicate comments
- **Per-Tab State Persistence**: Fixed temporary display of wrong content during sidebar refresh
  - View mode and grouping settings now properly maintained during refresh
  - Eliminated brief flashing of highlights in Tasks tab when creating new highlights
  - State restoration happens before rendering to prevent visual glitches
- **Localization Loading**: Fixed translations not loading when plugin installed from release
  - Translations now bundled directly into main.js instead of separate files
  - Ensures consistent i18n behavior across all installations

## [1.21.0] - 2025-10-31

### Added
- **Custom Pattern Support**: Added experimental custom pattern detection for highlights and comments via regex (Settings > Advanced)
  - Support for custom highlight patterns (e.g., Regex Mark plugin's `//text//` syntax)
  - Support for custom comment patterns (e.g., IA Writer comments)
  - Pattern validation with runtime safety limits
  - Conflict warnings for patterns that overlap with built-in syntax
- **HTML Comment Support**: Added support for HTML comment syntax `<!-- comment -->` as highlights/comments (Settings > Advanced)
  - HTML comments can appear adjacent to highlights and merge as footnotes
  - Supports same adjacency rules as native comments (blank lines break adjacency)
- **Alphabetical Sorting**: Added alphabetical sorting options (A-Z and Z-A) for highlights in sidebar (Settings > Display > Sort by)
- **Copy to Clipboard**: Added copy highlight text to clipboard button on hover over highlight cards
- **Multi-Paragraph Highlights**: Full support for highlights spanning multiple paragraphs
  - Works with both `==text==` and `%%comments%%` syntax
  - Comment addition and navigation work correctly across paragraphs
- **Adjacent Comment Merging**: Comments immediately following highlights (with optional footnotes between) are now merged as footnotes
  - Supports native comments (`%%comment%%`), HTML comments (`<!-- -->`), and custom pattern comments
  - Example: `==highlight==^[note]%%comment%%` treats the comment as a footnote
  - Blank lines break adjacency - preserves separate comments
- **Disable Collections Setting**: Added option to completely disable collections feature in settings (Settings > Collections)
- **Backup Organization**: Data backup files now stored in dedicated `backups/` folder with automatic migration of existing backups

### Enhanced
- **Settings UI Redesign**: Reorganized Styling section with separated "Colors" and "Color names" subsections for better clarity
- **Theme Compatibility**: Removed background colors from search container and tabs that conflicted with theme customization
- **Excluded Files Management**: Automatically removes non-existent paths when opening Excluded Files modal

### Fixed
- **Inline Comment Cursor**: Fixed cursor placement when adding inline footnotes to highlights
- **CSS Conflicts**: Fixed CSS custom properties clashing with theme color customization

## [1.20.0] - 2025-07-27

### Added
- **Minimum Character Count Filter**: Added setting to hide highlights and native comments shorter than specified character count from sidebar (Settings > Display)
- **Auto-unfold on Focus**: Added optional setting to automatically unfold content when focusing highlights from sidebar (Settings > Display)
- **Class-based Custom CSS**: Added support for class-based styling when using custom CSS (e.g., `.g { background: #00c80066; color: var(--text-normal); }`)

### Fixed
- **HTML Highlight Colors**: Fixed issue where non-HTML highlight colors could not be altered once changed at least once
- **Comment Expansion Persistence**: Fixed comment expansion state to persist across all three tabs and work for newly created highlights

### Enhanced
- **Settings UI**: Added periods to setting descriptions for consistency (Date format, Minimum character count, Excluded files)
- **Filter Logic**: Minimum character count filtering applies only to highlights and native comments, preserving regular footnote-based comments

## [1.19.0] - 2025-07-23

### Added
- **Typography Settings**: Added customizable font size controls in Settings > Display > Typography
  - **Main highlight text**: Adjust font size for the main highlight content (default 11px)
  - **Details text size**: Adjust font size for filename, line number, stats, buttons, etc. (default 11px)
  - **Comment text size**: Adjust font size for comment content (default 11px)
- **Real-time Updates**: Font size changes apply immediately when adjusted in settings
- **Input Validation**: Font size inputs accept values between 8-32px with validation

### Enhanced
- **Settings Organization**: Added dedicated Typography section under Display settings
- **User Control**: Independent control over different text elements for optimal readability customization

## [1.18.0] - 2025-07-22

### Fixed
- **Code Block Detection**: Fixed issue where `==` operators inside code blocks were incorrectly detected as highlight markers
- **Highlight Regex**: Updated markdown highlight regex to prevent matching across newlines and code block boundaries
- **Code Block Parsing**: Improved fenced code block detection with separate patterns for ``` and ~~~ blocks

## [1.17.0] - 2025-07-21

### Added
- **HTML Highlight Support**: Added support for HTML highlight syntax alongside existing markdown highlighting
  - `<font color="color">text</font>` - Font color highlighting
  - `<span style="background:color">text</span>` - Background color highlighting
  - `<mark>text</mark>` - Standard mark tag (defaults to yellow)
- **Color Format Support**: Supports hex colors (#835cf5, #f00), named colors (yellow, red, green, etc.), and case-insensitive matching

### Enhanced
- **Color Display**: HTML highlights display using background color, or font color if only font color is specified in the HTML
- **Read-Only Colors**: HTML highlights cannot have colors changed from sidebar (like native comments) since color is determined by HTML markup
- **Search Integration**: HTML highlights included in search and filtering functionality

## [1.16.0] - 2025-07-19

### Fixed
- **Nested Tag Support**: Fixed nested tags (e.g., `#project/tasks`) being truncated in sidebar display and search functionality
- **Tag Parsing**: Updated regex patterns to properly handle forward slashes in tag names
- **Search Autocomplete**: Fixed autocomplete suggestions for nested tags in search functionality

## [1.15.0] - 2025-07-19

### Added
- **Stable Highlight IDs**: Implemented stable identifier system that preserves highlight IDs across file rescans and plugin updates, preventing collection references from breaking
- **Migration System**: Added comprehensive backup and migration system with automatic validation and user feedback for version upgrades
- **Collection Reference Validation**: Added post-migration validation that checks for broken collection references and provides detailed user feedback

### Enhanced
- **Data Protection**: Collections and highlights now survive plugin updates, external sync, and file changes without data loss
- **User Feedback**: Clear migration messages inform users of success or specific issues that need manual attention
- **Automatic Cleanup**: System automatically removes broken references and maintains clean data state

### Fixed
- **Collection Persistence**: Fixed collections being lost during plugin updates and external settings changes
- **Highlight ID Stability**: Fixed highlights getting new IDs during rescans, which broke collection relationships

## [1.14.0] - 2025-07-19

### Added
- **Custom Color Names**: Added optional naming system for highlight colors in settings - when set, custom names appear in "Group By Color" instead of hex codes
- **External Settings Sync**: Implemented automatic detection and reload of external settings changes, enabling seamless sync between vaults without requiring manual app reloads

### Enhanced
- **Settings UI**: Improved color settings layout with "Highlight name" fields

## [1.13.0] - 2025-07-19

### Fixed
- **Highlight Parsing with Special Characters**: Fixed regex parsing issue where highlights containing `=` characters and comments containing `%` characters would be incorrectly parsed, causing content to be skipped or merged across multiple highlights

## [1.12.0] - 2025-07-18

### Added
- **File Context Menu**: Added right-click context menu to file names in the sidebar with options to open in new tab, split right, and access default Obsidian file operations
- **Link Hover Preview**: Added hover with modifier keys support in the sidebar for quick file previews
- **File Exclusion System**: Added comprehensive file and folder exclusion settings to hide specific files/folders from highlight detection
- **Moment.js Date Formatting**: Added new setting that supports moment.js timestamp formatting with customizable date display patterns
- **Enhanced Comment Interaction**: Added setting to optionally select comment text when clicked in the sidebar, instead of just positioning the cursor

### Fixed
- **Duplicate Comments Bug**: Fixed duplicate comments appearing when a highlight had no markdown content after it
- **Slow Launch Performance**: Fixed slow plugin startup on boot, especially with thousands of markdown files
- **"All" Tab Performance**: Fixed hangs and performance issues by restricting display to 100 highlights per page with pagination
- **Character Filtering**: Fixed unwanted characters appearing in highlights when they shouldn't
- **Sequential Footnote Order**: Fixed footnotes being added in reverse order - now maintains chronological sequence
- **Inline Footnote Positioning**: Fixed inline footnotes being inserted at footnote definitions instead of after highlights

### Enhanced
- **Settings Organization**: Cleaned up and reorganized color settings with better visual hierarchy
- **Excalidraw Detection**: Made Excalidraw file filtering more robust with improved detection methods
- **Footnote Spacing**: Removed unnecessary whitespace between footnote additions for cleaner formatting

## [1.10.0] - 2025-07-12

### Added
- **Advanced Search System**: Complete search system overhaul with AST-based parsing and proper operator precedence
  - Support for `#tag` and `@collection` filters with intelligent autocomplete
  - Logical operators: `AND`, `OR` with correct precedence (AND binds tighter than OR)
  - Parentheses support for grouping: `(#urgent OR #work) AND @archive`
  - Exclude filters: `-#spam` and `-@archive` for negative filtering
  - Full-text search integration: `phishing #malware` combines text and tag filtering
  - Real-time search preview showing parsed query logic
  - Obsidian-style autocomplete with keyboard navigation (↑↓ arrows, Enter, Esc)
- **Inline Comment Support**: New `^[comment content]` syntax for immediate comments attached to highlights
  - Mixed footnote support: combine standard `[^key]` and inline `^[content]` on same highlight
  - Setting option: "Use inline footnotes by default" for controlling comment creation method
  - Automatic text selection when adding new inline comments via "Add comment" button
- **Enhanced Filter Dropdown**: Improved tag and collection filtering with better UX
  - Alphabetical sorting with proper locale-aware comparison (supports multiple languages)
  - Unicode character support for international tags (Chinese, Japanese, Arabic, etc.)
  - Improved visual organization and accessibility

### Enhanced
- **Search Parser Architecture**: Moved from simple token matching to full Abstract Syntax Tree (AST) parsing
- **Filter Integration**: Smart search works seamlessly with existing tag/collection filter dropdowns
- **Real-time Feedback**: Live preview shows exactly how complex queries will be interpreted
- **Unified Filtering**: All filtering systems (search, dropdowns, native comments) work together with AND logic
- **Tag Recognition**: Improved hashtag extraction with full Unicode support for international characters
- **Internationalization**: Better support for non-Latin scripts in tag names and filtering

## [1.0.6] - 2025-07-08

### Changed
- **UI Text Consistency**: Updated all UI text elements to use proper sentence case formatting for better consistency and readability
- **Settings Tab Cleanup**: Removed unnecessary plugin name heading from settings tab per Obsidian guidelines
- **Accessibility Improvements**: Replaced aria-label attributes with setTooltip function for better accessibility and user experience
- **Vault-Specific Storage**: Replaced localStorage with App.saveLocalStorage/loadLocalStorage for vault-specific data persistence
- **Timeout Handling**: Updated timeout implementations to use proper web API methods (window.setTimeout/clearTimeout) with number types instead of Node.js-specific types

### Fixed
- **Command Cleanup**: Collection commands are now properly removed from the command palette when collections are deleted using removeCommand()
- **Launch Behavior**: Plugin no longer forces the sidebar to open automatically when Obsidian launches
- **TypeScript Build**: Fixed build error related to private property access in CollectionsManager

### Removed
- **Obsolete Code**: Removed obsolete command tracking code and deleted collection name tracking system

## [1.0.5] - 2025-06-13

### Added
- **Native Comment Syntax Support**: Added support for Obsidian's comment syntax `%% comment text %%` that appears in the sidebar alongside highlights
- **Native Comment Styling**: Native comments display with distinct muted styling to differentiate from regular highlights
- **Native Comment Integration**: Native comments work with all existing features (focus on click, collections, search, grouping) but exclude color picker and footnote comment functionality
- **Native Comment Toggle**: Native comments can be enabled/disabled within the sidebar by clicking on the icon in actions menu.
- **Hide Toolbar and Highlight Actions**: Added toggles in settings to hide the toolbar and/or highlight actions for a cleaner sidebar interface.

### Fixed
- **PDF File Parsing**: Fixed issue where PDF files were being parsed for highlights. PDF files now display "PDF highlights are not supported." message instead. Will revisit if PDF.JS is updated.
- **Date Grouping Timezone Issue**: Fixed date grouping logic that was using UTC time instead of local timezone, causing highlights from previous days to appear under incorrect date headers
- **Duplicate Timestamps**: Fixed issue where multiple highlights created in the same scanning operation would receive identical timestamps, causing incorrect date grouping and sorting
- **Timestamp Preservation**: Fixed issue where existing highlights would lose their original creation timestamps upon reload.
- **Comment Grouping**: Renamed "Comments" grouping to "Highlight comments" and excluded native comments from comment grouping (they now appear in "No Comments" group)
- **Quote Display**: Fixed proper display of quotes in the sidebar
- **Code Block Exclusion**: Fixed issue where highlights inside fenced code blocks and inline code were being detected and displayed in the sidebar

## [1.0.4] - 2025-06-05

### Added
- **Show Filenames Setting**: Added toggle in settings to control whether note titles appear below highlights in "All Notes" and "Collections" views.
- **Show Timestamps Setting**: Added toggle in settings to control whether timestamps appear on highlight cards.

### Fixed
- **Timestamp Positioning**: Improved timestamp positioning and layout within highlight cards on smaller screens.

### Changed
- **CSS Refactoring**: Moved all inline styles to CSS classes for better maintainability, except for dynamic dropdown positioning which requires runtime calculations.
- **Code Cleanup**: Removed exhaustive console logging statements to improve performance and reduce noise.
- **Collection Notices**: Removed notification popups when creating, editing, or deleting collections for a cleaner user experience.