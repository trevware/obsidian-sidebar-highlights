import {
    App,
    Component,
    ItemView,
    MarkdownRenderer,
    Notice,
    Platform,
    Scope,
    TFile,
    WorkspaceLeaf,
    getIcon,
    getIconIds,
    moment,
    normalizePath,
    parseLinktext,
    resolveSubpath,
    setIcon,
    setTooltip
} from 'obsidian';
import type HighlightCommentsPlugin from '../../main';
import type { Task, TaskStatus } from '../../main';
import { TaskManager } from '../managers/task-manager';
import { TaskRenderer } from '../renderers/task-renderer';
import { statusToCheckboxState } from '../utils/task-status';
import { SQUIRCLE_PATH } from '../utils/squircle-icon';
import { dateLocale, t } from '../i18n';
import { onLongPress } from '../utils/long-press';
import { addDays, dueLabel, isoToday, nowTime, rowDateLabel, startOfWeek, weekday } from './dates';
import type { DateLabel, DateWords } from './dates';
import { TIME_PRESETS, displayTime, formatTime, parseTime } from './times';
import { openNoteAt } from './open-note';
import { stripCalendarRef } from '../calendar/ids';
import { stripThingsId } from '../things/ids';
import {
    breadcrumbFor,
    buildGroups,
    childProgress,
    listDefaults,
    followNote,
    outsideSidebar,
    isOpenTask,
    displayChanges,
    listCounts,
    listKey,
    migrateStoredDisplay,
    railAreas,
    railPinned,
    resolveGroupMode,
    sameList,
    SMART_LISTS,
    statusOf,
    taskKey,
    tasksForList,
    movePin,
    togglePin
} from './task-views';
import type { AddTarget, DisplayOptions, GroupLabels, GroupMode, ListRef, NoteInfo, SmartListId, SortMode, TaskGroup } from './task-views';
import { editableTitle, formatTaskLine, notesText, parseTaskLine, setDueInText, withState, withText, withTitle } from './task-line';
import { titleCase, titleCaseTyped } from './capitalize';
import { parseDateTimeQuery, setSlashDayFirst } from './quick-parse';
import { rank } from './fuzzy';
import { TaskWriter } from './task-writer';
import type { LineChange, RangeChange, TextSpan } from './task-writer';
import { findHeading, headingSectionEnd, newHeadingLevel, titleOf } from './task-move';
import { deleteSection, levelChoices, linkSafeHeading, removeHeading, renameHeading, retargetLink, setHeadingLevel } from './heading-edit';
import type { HeadingEdit } from './heading-edit';
import { TaskDrag } from './task-drag';
import { RailDrag } from './rail-drag';
import { IconPicker } from './icon-picker';
import { lucideIds } from './icon-sets';
import { NoteRefresher } from './note-refresh';
import { cleanNoteName, folderOf, newNotePath } from './new-note';
import { NewNotePanel } from './new-note-panel';
import { paintRun } from './row-runs';
import type { HeadingRef, HeadingTarget, MoveTarget, NoteHeading } from './task-move';
import { GlassPalette } from './glass-palette';
import type { PaletteItem, PaletteStage } from './glass-palette';
import { QuickAdd } from './quick-add';
import { continueList, indentSelection, wrapSelection } from './notes-editing';
import { createNotesEditor } from './notes-editor';
import { forgetHeading, keepHeading, keptIn, renamedKeptHeading } from './kept-headings';
import type { NotesEditor } from './notes-editor';
import { SubtaskField } from './subtask-field';
import { GlassMenu } from './glass-menu';
import { MARKER_DEFS, markerDef } from './markers';
import { EASE, arrive, capture, collapse, flip, motionAllowed, snapshot } from './motion';
import type { GlassMenuItem } from './glass-menu';
import type { Destination, QuickAddPrefill } from './quick-add';

export const VIEW_TYPE_TASKS = 'sidebar-highlights-tasks';

/**
 * A keyboard shortcut to show beside an action, or nothing on a phone or
 * tablet, where there's usually no keyboard to press it on.
 */
function shortcut(keys: string | undefined): string | undefined {
    return Platform.isMobile ? undefined : keys;
}

function withShortcut(label: string, keys: string): string {
    return Platform.isMobile ? label : `${label} (${keys})`;
}

/** A group that is itself one day (Today, or a day in Upcoming), so its rows don't repeat the day. */
function datesShared(group: TaskGroup): boolean {
    return group.kind === 'date' && (group.key === 'today' || group.key.startsWith('day:'));
}

const STORAGE = {
    list: 'sidebar-highlights-tasks-list',
    sidebarList: 'sidebar-highlights-tasks-sidebar-list',
    cardHint: 'sidebar-highlights-tasks-card-hint',
    /** Each list's Display choices that differ from its defaults. */
    display: 'sidebar-highlights-tasks-display-2',
    /** Before 2.10: every option of a list, saved whenever one changed. */
    displayBefore: 'sidebar-highlights-tasks-display',
    collapsed: 'sidebar-highlights-tasks-collapsed',
    rail: 'sidebar-highlights-tasks-rail',
    destination: 'sidebar-highlights-tasks-destination',
    newHeading: 'sidebar-highlights-tasks-new-heading'
};

/**
 * How long a just-completed task stays in place before it leaves its list or
 * moves to the bottom: long enough to see the tick land, counted from the
 * last tick, so a run of quick ticks holds still and then settles together.
 */
const LINGER_MS = 600;
/** Rows drawn before a list asks to show more, so a big Logbook stays quick. */
const ROW_CAP = 300;
/** Below this width the rail tucks away behind a button. */
const NARROW_PX = 760;
/** A list this wide fits the toast between the bottom controls. */
const ROOMY_PX = 620;

const SMART_ICONS: Record<SmartListId, string> = {
    today: 'sun',
    upcoming: 'calendar-range',
    anytime: 'list-todo',
    'in-progress': 'circle-dot',
    questions: 'circle-help',
    logbook: 'circle-check'
};

/** The status lists wear their own status mark, so the rail and the rows speak one language. */
const STATUS_LISTS: Partial<Record<SmartListId, TaskStatus>> = {
    'in-progress': 'in-progress',
    questions: 'question',
    logbook: 'done'
};

function paintListIcon(el: HTMLElement, id: SmartListId): void {
    const status = STATUS_LISTS[id];
    if (status) paintGlyph(el.createDiv({ cls: 'sh-task-glyph is-icon' }), { status, priority: undefined });
    else setIcon(el, SMART_ICONS[id]);
}

interface UndoEntry {
    label: string;
    undo: () => Promise<void>;
}

/**
 * Tasks as a full tab, organised the way Things and Todoist organise a day:
 * a rail of lists on the left (Today, Upcoming, Anytime, the two statuses,
 * Logbook, then every note with open tasks under its folder), and one calm
 * column of tasks on the right.
 *
 * The floating controls (the top bar, the palette, quick add, the selection
 * bar, menus and toasts) are glass, the same surface as Oriko's, so they read
 * as one system. Task rows themselves stay solid and themed: glass belongs on
 * what floats over content, never on the content.
 *
 * The keyboard model follows Linear and Todoist: J/K move a highlight, X
 * selects, single letters act on the highlight or the selection, and ⌘K or /
 * opens the palette for everything else.
 */
export class TasksTabView extends ItemView {
    private plugin: HighlightCommentsPlugin;
    private taskManager: TaskManager;
    private renderer: TaskRenderer;
    private writer: TaskWriter;

    private allTasks: Task[] = [];
    private loaded = false;
    private list: ListRef = { kind: 'smart', id: 'today' };
    private displayByList: Record<string, Partial<DisplayOptions>> = {};
    private collapsed = new Set<string>();
    private highlightKey: string | null = null;
    private anchorKey: string | null = null;
    private selected = new Set<string>();
    private expandedKey: string | null = null;
    /** The field in the open card for typing subtasks, while it's up. */
    private subtaskField: SubtaskField | null = null;
    private lingering = new Set<string>();
    /** Rows whose checkbox just changed, so the new glyph plays its pop once. */
    private justChanged = new Set<string>();
    /** Rows already repainted ahead of a write, which shouldn't pop twice. */
    private previewed = new Set<string>();
    private rowCap = ROW_CAP;
    private order: Task[] = [];
    private orderIndex = new Map<string, number>();
    /** The row element and task for every drawn row, by task key. */
    private rowEls = new Map<string, HTMLElement>();
    private rowTasks = new Map<string, Task>();
    /** The minute the clock last showed, so a tick only redraws when it moves on. */
    private clock = nowTime();
    /** The group each group element draws, so a drag knows the note and heading under it. */
    private groupEls = new WeakMap<HTMLElement, TaskGroup>();
    private drag!: TaskDrag;
    private railDrag!: RailDrag;
    private iconPicker!: IconPicker;
    /** The Lucide icons this Obsidian has, read once. */
    private lucideCache: string[] | null = null;
    private rowGroups = new Map<string, TaskGroup>();
    private rowSigs = new Map<string, string>();
    private groupSignature = '';
    /** Bumped by each rebuild, so a slice still drawing for an older one stops. */
    private renderGeneration = 0;
    /** Rows are still being drawn in slices, so the list isn't complete yet. */
    private planPending = false;
    /** Tasks just added that are waiting for their rows to be drawn. */
    private pendingReveal: { keys: string[]; scroll: boolean } | null = null;
    /** Row ids that changed with a move, old to new, so rows slide to their new places. */
    private flipRemap: Map<string, string> | null = null;
    /** The display menu switch being flipped, while the menu redraws around it. */
    private flippedToggle: string | null = null;
    private paintedHighlight: string | null = null;
    private paintedSelection = new Set<string>();
    /** A change arrived while the tab was in the background. */
    private dirty = false;
    /** Bumped whenever the task data changes, so derived views know to rebuild. */
    private dataVersion = 0;
    private railSignature = '';
    private progressCache: { version: number; map: Map<string, { done: number; total: number }> } | null = null;
    private titleCache = new Map<string, DocumentFragment>();
    private undoStack: UndoEntry[] = [];
    private railHidden = false;
    private narrow = false;
    private pendingG = 0;
    /** What drove the last action, so a completion from the keys can hand the highlight on. */
    private lastInput: 'keyboard' | 'pointer' = 'pointer';
    /** Ticked rows waiting to settle, and the timer that settles them. */
    private settling: string[] = [];
    private settleTimer: number | null = null;
    /** When a single click last opened a card, so the double-click it belongs to leaves it open. */
    private cardByClickAt = 0;
    /** Whether the tab sat in a sidebar when it last looked, to notice it moving. */
    private placedInSidebar = false;

    private shell!: HTMLElement;
    private rail!: HTMLElement;
    private main!: HTMLElement;
    private scroller!: HTMLElement;
    private column!: HTMLElement;
    private topbar!: HTMLElement;
    private bulkbar!: HTMLElement;
    private toastEl: HTMLElement | null = null;
    private toastTimer: number | null = null;
    private menuEl: HTMLElement | null = null;
    /** The bottom bar's New heading button, shown on a note's list grouped by heading. */
    private newHeadingButton: HTMLElement | null = null;
    /** A new heading's name field, while it's being typed. */
    private newHeadingField: HTMLElement | null = null;
    private menuCleanup: (() => void) | null = null;
    private cardComponent: Component | null = null;
    private palette!: GlassPalette;
    private quickAdd!: QuickAdd;
    private newNote!: NewNotePanel;
    private glassMenu!: GlassMenu;
    private refreshTimers = new Map<string, number>();
    private resizer: ResizeObserver | null = null;

    constructor(leaf: WorkspaceLeaf, plugin: HighlightCommentsPlugin) {
        super(leaf);
        this.plugin = plugin;
        this.taskManager = new TaskManager(plugin);
        this.renderer = new TaskRenderer(plugin);
        this.writer = new TaskWriter(plugin.app);

        // ⌘K is Obsidian's Insert link everywhere, and Obsidian claims it before
        // the tab's own listener sees it, so search takes it in the tab's scope.
        this.scope = new Scope(this.app.scope);
        this.scope.register(['Mod'], 'k', () => {
            if (this.quickAdd.isOpen || this.newNote.isOpen || this.glassMenu.isOpen || this.menuEl || this.iconPicker.isOpen) return true;
            this.togglePalette();
            return false;
        });
        // Once anything in the tab answers Escape, this scope is the one
        // Obsidian asks first, and it would hand these keys on to Obsidian's
        // own hotkeys: ⌘↵ is Open link in new tab, ⌘B and ⌘I are bold and
        // italic. Those run, swallow the key, and quick add's "add and keep
        // going", Open to the side, and the notes editor never see it.
        // Claiming the tab's own shortcuts here lets them through to the tab.
        for (const key of ['Enter', 'b', 'i', 'a', 'z', 'Backspace']) this.scope.register(['Mod'], key, () => true);
        // ⌘⇧N adds a heading to the note on screen, as in Things.
        this.scope.register(['Mod', 'Shift'], 'n', () => {
            if (!this.canAddHeading() || this.quickAdd.isOpen || this.newNote.isOpen || this.palette.isOpen || this.glassMenu.isOpen || this.iconPicker.isOpen) return true;
            this.startNewHeading();
            return false;
        });
    }

    getViewType(): string {
        return VIEW_TYPE_TASKS;
    }

    getDisplayText(): string {
        return t('tasksTab.title');
    }

    getIcon(): string {
        return 'list-checks';
    }

    async onOpen(): Promise<void> {
        this.restoreState();

        const root = this.contentEl;
        root.empty();
        root.addClass('sh-tasks-view');

        this.shell = root.createDiv({ cls: 'sh-tasks-shell' });
        // The rail's glass panel: its lists scroll, and New note stays at the bottom.
        const railPanel = this.shell.createDiv({ cls: 'sh-tasks-rail-panel' });
        this.rail = railPanel.createDiv({ cls: 'sh-tasks-rail' });
        const newNote = railPanel.createDiv({ cls: 'sh-rail-foot' }).createEl('button', { cls: 'sh-rail-new' });
        setIcon(newNote.createSpan({ cls: 'sh-rail-new-icon' }), 'plus');
        newNote.createSpan({ text: t('tasksTab.actions.newNote') });
        newNote.addEventListener('click', (event) => {
            event.stopPropagation();
            this.openNewNote();
        });
        this.main = this.shell.createDiv({ cls: 'sh-tasks-main' });
        // In a narrow pane the rail floats over the list like a drawer, and a
        // tap anywhere off it puts it away.
        const scrim = this.shell.createDiv({ cls: 'sh-rail-scrim' });
        scrim.addEventListener('click', () => {
            this.toggleRail();
            this.focusList();
        });
        this.scroller = this.main.createDiv({ cls: 'sh-tasks-scroll' });
        this.scroller.setAttr('tabindex', '-1');
        this.column = this.scroller.createDiv({ cls: 'sh-tasks-column' });
        this.topbar = this.main.createDiv({ cls: 'sh-tasks-controls' });
        this.bulkbar = this.main.createDiv({ cls: 'sh-glass sh-bulkbar' });

        this.palette = new GlassPalette(this.main, this.shell);
        this.iconPicker = new IconPicker(this.main, this.shell, () => (this.lucideCache ??= lucideIds(getIconIds())));
        // On the shell, so it can open over the rail as well as the list.
        this.glassMenu = new GlassMenu(this.shell);
        this.quickAdd = new QuickAdd(this.main, {
            today: () => isoToday(),
            formatDate: (iso) => this.formatDate(iso),
            dateLabel: (iso) => this.dateLabel(iso).text,
            formatTime: (time) => this.formatTime(time),
            timeLabel: (time) => this.timeLabel(time),
            destinationLabel: (destination) => this.destinationLabel(destination),
            destinationIcon: (destination) => this.noteIcon(destination.path),
            defaultDestination: () => this.defaultDestination(),
            defaultDate: () => this.list.kind === 'smart' && this.list.id === 'today' ? isoToday() : undefined,
            chooseDestination: (done, current) => this.pickDestination(done, current),
            submit: (lines, destination, notes) => this.addLines(lines, destination, notes),
            capitalize: () => this.plugin.settings.capitalizeTasks,
            showPreview: () => this.plugin.settings.quickAddPreview,
            notesEditor: (parent, options) => createNotesEditor(this.app, parent, options),
            onClose: () => this.focusList()
        });
        this.newNote = new NewNotePanel(this.main, {
            defaultFolder: () => this.defaultNoteFolder(),
            chooseFolder: (done, current) => this.pickFolder(done, current),
            existing: (path) => this.existingNote(normalizePath(path))?.path ?? null,
            submit: async (path) => (await this.createNote(normalizePath(path)))?.path ?? null,
            onClose: () => this.focusList(),
            opened: (path, created) => {
                this.setList({ kind: 'note', path });
                if (created) this.openQuickAdd({ destination: { path } });
            }
        });

        this.drag = new TaskDrag(this.column, this.scroller, {
            taskOf: (row) => this.rowTasks.get(row.dataset.key ?? ''),
            groupOf: (el) => {
                const group = this.groupEls.get(el);
                if (group?.kind === 'heading' && group.add?.path) return { path: group.add.path, heading: group.add.heading ?? '', headingLine: group.add.headingLine };
                if (group?.kind === 'note') return { path: group.key.slice('note:'.length) };
                return null;
            },
            carried: (task) => {
                if (this.selected.size > 1 && this.selected.has(taskKey(task))) {
                    const tasks = this.targets();
                    if (this.sharedNote(tasks)) return tasks;
                }
                return [task];
            },
            canDrag: () => this.expandedKey === null && !this.palette.isOpen && !this.iconPicker.isOpen,
            inNoteOrder: () => this.display().sort === 'file',
            completedLast: () => this.display().showCompleted && this.display().completedLast,
            drop: (tasks, target, heading, from) => {
                const label = heading === (from.section ?? '') ? null : heading || t('tasksTab.palette.noHeading');
                return this.moveTasksTo(tasks, target, label, false);
            },
            headingOf: (el) => this.headingGroupOf(el),
            sectionEnd: (path, line) => headingSectionEnd(this.headingsOf(path), line),
            dropHeading: (path, heading, target) => this.moveHeadingTo(path, heading, target),
            rail: () => (this.railHidden ? null : this.rail),
            railNote: (el, tasks) => {
                const path = el.closest<HTMLElement>('.sh-rail-item[data-path]')?.dataset.path;
                if (!path || tasks.every(task => task.filePath === path)) return null;
                return this.app.vault.getAbstractFileByPath(path) instanceof TFile ? path : null;
            },
            dropOnNote: (tasks, path) => this.moveToNote(tasks, path, { kind: 'loose' }, this.noteInfo.basename(path))
        });
        this.registerDomEvent(this.column, 'pointerdown', (event) => this.drag.down(event));
        this.registerDomEvent(this.contentEl, 'pointerdown', () => {
            this.lastInput = 'pointer';
        }, { capture: true });
        // Capture, so a drag's release never reaches the list as a click.
        this.registerDomEvent(this.scroller, 'click', (event) => this.drag.click(event), true);

        // Every click in the list goes through one handler, so rows carry no
        // listeners of their own.
        this.scroller.addEventListener('click', (event) => this.onListClick(event));
        this.column.addEventListener('dblclick', (event) => this.onListDoubleClick(event));
        this.column.addEventListener('contextmenu', (event) => this.onListContextMenu(event));
        onLongPress(this.column, (event) => this.onListContextMenu(event));
        this.rail.addEventListener('contextmenu', (event) => this.onRailContextMenu(event));
        onLongPress(this.rail, (event) => this.onRailContextMenu(event));
        this.railDrag = new RailDrag(this.rail, {
            canDrag: () => !this.palette.isOpen && !this.quickAdd.isOpen && !this.newNote.isOpen && !this.glassMenu.isOpen && !this.iconPicker.isOpen,
            reorder: (path, before) => this.reorderPin(path, before)
        });
        this.registerDomEvent(this.rail, 'pointerdown', (event) => this.railDrag.down(event));
        this.registerDomEvent(this.rail, 'click', (event) => this.railDrag.click(event), true);
        // Clicking anywhere outside an open card closes it. Surfaces the card
        // opens (the palette, menus, quick add) don't count as outside.
        root.addEventListener('mousedown', (event) => {
            if (!this.expandedKey) return;
            const target = event.target as HTMLElement;
            if (target.closest('.sh-task-row.is-expanded, .sh-palette, .sh-palette-backdrop, .sh-menu, .sh-quickadd, .sh-bulkbar, .sh-toast')) return;
            this.setExpanded(null);
            this.paintSelection();
        });

        // Row icons are drawn by CSS from Obsidian's own icons, so a row holds
        // no SVG of its own for them.
        const icons: Record<string, string> = { calendar: 'calendar', progress: 'list-checks', context: 'align-left', note: 'file-text' };
        const serializer = new XMLSerializer();
        const props: Record<string, string> = {};
        for (const [name, id] of Object.entries(icons)) {
            const svg = getIcon(id);
            if (svg) props[`--sh-icon-${name}`] = `url("data:image/svg+xml;utf8,${encodeURIComponent(serializer.serializeToString(svg))}")`;
        }
        root.setCssProps(props);

        this.registerEvent(this.app.workspace.on('active-leaf-change', () => {
            if (this.dirty && this.contentEl.isShown()) this.render();
        }));
        // This note follows whichever note opens, and leaves the focus there.
        this.registerEvent(this.app.workspace.on('file-open', (file) => {
            const next = followNote(this.list, file?.path ?? null);
            if (next) this.showList(next, false);
            // On another list, This note's count still follows along.
            else if (this.contentEl.isShown()) this.renderRail(isoToday());
        }));
        // Dragged out of the sidebar, This note goes, and its list with it.
        this.registerEvent(this.app.workspace.on('layout-change', () => {
            const sidebar = this.inSidebar();
            if (sidebar !== this.placedInSidebar) {
                // Moved into or out of a sidebar: it takes up the list kept for there.
                this.placedInSidebar = sidebar;
                const next = this.storedList(sidebar);
                if (!sameList(next, this.list) || (next.kind === 'note' && next.follow) !== (this.list.kind === 'note' && this.list.follow)) {
                    this.showList(next, false);
                    return;
                }
            }
            // Unchanged rails return straight away, so this is cheap on every layout change.
            this.renderRail(isoToday());
        }));

        this.registerDomEvent(document, 'keydown', (event) => this.handleKey(event), true);
        // A time due today turns overdue once it has gone by, with nothing else changing.
        this.registerInterval(window.setInterval(() => this.onClockTick(), 30_000));

        this.resizer = new ResizeObserver(() => {
            this.applyWidth();
            // Coming back into view (a sidebar expanding, say) with nothing
            // making it the active tab still catches up on what changed.
            if (this.dirty && this.contentEl.isShown()) this.render();
        });
        this.resizer.observe(this.shell);
        this.resizer.observe(this.main);

        this.registerEvent(this.app.vault.on('modify', (file) => this.scheduleRefresh(file.path)));
        this.registerEvent(this.app.vault.on('create', (file) => this.scheduleRefresh(file.path)));
        this.registerEvent(this.app.vault.on('delete', (file) => {
            this.allTasks = this.allTasks.filter(task => task.filePath !== file.path);
            this.dataVersion++;
            this.render();
        }));
        this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
            this.allTasks = this.allTasks.filter(task => task.filePath !== oldPath);
            this.dataVersion++;
            if (this.list.kind === 'note' && this.list.path === oldPath) this.list = { ...this.list, path: file.path };
            this.scheduleRefresh(file.path);
        }));
        // A kept heading shows from the note's headings as Obsidian reads
        // them, so the list catches up when they're read again.
        this.registerEvent(this.app.metadataCache.on('changed', (file) => {
            if (this.list.kind === 'note' && this.list.path === file.path && this.plugin.settings.keptHeadings[file.path]) this.update();
        }));

        this.renderTopbar();
        this.applyWidth();
        this.render();

        this.allTasks = await this.taskManager.scanAllTasks(true, true);
        this.dataVersion++;
        this.loaded = true;
        this.render();
        this.focusList();
    }

    async onClose(): Promise<void> {
        this.cancelSettling();
        this.drag?.destroy();
        this.railDrag?.destroy();
        this.palette?.close();
        this.iconPicker?.close();
        this.glassMenu?.close();
        this.quickAdd?.close(true);
        this.subtaskField?.close(false);
        this.closeMenu();
        this.resizer?.disconnect();
        this.cardComponent?.unload();
        for (const timer of this.refreshTimers.values()) window.clearTimeout(timer);
        if (this.toastTimer) window.clearTimeout(this.toastTimer);
    }

    // ── Public entry points for commands ────────────────────────────────

    togglePalette(): void {
        if (this.palette.isOpen) this.palette.close();
        else this.openPalette();
    }

    openQuickAdd(prefill: QuickAddPrefill = {}): void {
        this.syncDateOrder();
        this.palette.close();
        this.closeMenu();
        this.quickAdd.open(prefill);
    }

    /** Draws the list again, for a setting that changes how its rows read. */
    redraw(): void {
        if (this.contentEl.isShown()) this.render();
        else this.dirty = true;
    }

    hasTargets(): boolean {
        return this.targets().length > 0;
    }

    // ── State ───────────────────────────────────────────────────────────

    private readJson<T>(key: string, fallback: T): T {
        try {
            const raw: unknown = this.app.loadLocalStorage(key);
            if (typeof raw !== 'string' || raw === '') return fallback;
            return JSON.parse(raw) as T;
        } catch {
            return fallback;
        }
    }

    private writeJson(key: string, value: unknown): void {
        try {
            this.app.saveLocalStorage(key, JSON.stringify(value));
        } catch {
            // Storage is a convenience: losing it only forgets a view setting.
        }
    }

    private restoreState(): void {
        this.placedInSidebar = this.inSidebar();
        this.list = this.storedList(this.placedInSidebar);
        const display = this.readJson<Record<string, Partial<DisplayOptions>> | null>(STORAGE.display, null);
        if (display) {
            this.displayByList = display;
        } else {
            this.displayByList = migrateStoredDisplay(this.readJson<unknown>(STORAGE.displayBefore, null));
            this.writeJson(STORAGE.display, this.displayByList);
        }
        this.collapsed = new Set(this.readJson<string[]>(STORAGE.collapsed, []));
        this.railHidden = this.readJson<boolean>(STORAGE.rail, false);
    }

    private display(): DisplayOptions {
        return { ...listDefaults(this.list), ...(this.displayByList[listKey(this.list)] ?? {}) };
    }

    private setDisplay(patch: Partial<DisplayOptions>): void {
        this.setDisplayQuiet(patch);
        this.render(true, true);
    }

    private isDisplayChanged(): boolean {
        const display = this.display();
        const defaults = listDefaults(this.list);
        return (Object.keys(defaults) as Array<keyof DisplayOptions>)
            .some(key => display[key] !== defaults[key]);
    }

    private setList(ref: ListRef): void {
        if (sameList(ref, this.list)) {
            this.scroller.scrollTop = 0;
            return;
        }
        if (this.narrow && !this.railHidden) this.toggleRail();
        this.showList(ref, true);
        this.focusList();
    }

    /** In the left or right sidebar, where This note has a note beside it to follow. */
    private inSidebar(): boolean {
        const root = this.leaf.getRoot();
        return root === this.app.workspace.leftSplit || root === this.app.workspace.rightSplit;
    }

    /**
     * The list kept for a place. The sidebar remembers its own and starts on
     * This note; a tab of its own starts on Today and never shows This note.
     */
    private storedList(sidebar: boolean): ListRef {
        const stored = this.readJson<ListRef | null>(sidebar ? STORAGE.sidebarList : STORAGE.list, null);
        const list = stored && (stored.kind === 'note' || SMART_LISTS.includes(stored.id)) ? stored : null;
        if (!sidebar) return outsideSidebar(list ?? { kind: 'smart', id: 'today' });
        return list && !(list.kind === 'note' && list.follow) ? list : this.thisNote();
    }

    /**
     * Today's daily note, when there is one: where the Daily notes plugin
     * puts it, or else a note named for today's date.
     */
    private todaysDailyNote(): string | null {
        const options = dailyNoteOptions(this.app);
        const format = options?.format ? options.format : 'YYYY-MM-DD';
        const name = moment().format(format);
        const path = normalizePath(`${options?.folder ? `${options.folder}/` : ''}${name}.md`);
        if (this.app.vault.getAbstractFileByPath(path) instanceof TFile) return path;
        const named = this.app.metadataCache.getFirstLinkpathDest(name.split('/').pop() ?? name, '');
        return named?.extension === 'md' ? named.path : null;
    }

    /** This note, on the note open now, or the one it showed last. */
    private thisNote(): Extract<ListRef, { kind: 'note' }> {
        const open = this.app.workspace.getActiveFile()?.path;
        const last = this.list.kind === 'note' && this.list.follow ? this.list.path : '';
        return { kind: 'note', path: open?.endsWith('.md') ? open : last, follow: true };
    }

    /** Puts another list up without moving the focus, so This note can follow notes as they open. */
    private showList(ref: ListRef, animate: boolean): void {
        // Rows waiting to settle don't follow you to another list.
        this.cancelSettling();
        this.list = ref;
        this.writeJson(this.inSidebar() ? STORAGE.sidebarList : STORAGE.list, ref);
        this.selected.clear();
        this.expandedKey = null;
        this.highlightKey = null;
        this.rowCap = ROW_CAP;
        this.render();
        this.scroller.scrollTop = 0;
        if (animate) arrive(this.column);
    }

    // ── Data ────────────────────────────────────────────────────────────

    private scheduleRefresh(path: string): void {
        if (!path.endsWith('.md')) return;
        const existing = this.refreshTimers.get(path);
        if (existing) window.clearTimeout(existing);
        this.refreshTimers.set(path, window.setTimeout(() => {
            this.refreshTimers.delete(path);
            // Our own writes were already read back, so their echo changes nothing.
            void this.refreshFile(path).then((changed) => {
                if (changed) this.update();
            });
        }, 250));
    }

    /** Re-reads one note's tasks. Returns whether anything about them changed. */
    private refreshFile(path: string): Promise<boolean> {
        return this.noteRefresher.refresh(path, async () => {
            const file = this.app.vault.getAbstractFileByPath(path);
            return file instanceof TFile && this.taskManager.shouldProcessFile(file)
                ? await this.taskManager.scanFileForTasks(file, true, true)
                : [];
        });
    }

    private readonly noteRefresher = new NoteRefresher(() => this.allTasks, (tasks) => {
        this.allTasks = tasks;
        this.dataVersion++;
    });

    private async refreshFiles(paths: Iterable<string>): Promise<boolean> {
        let changed = false;
        for (const path of new Set(paths)) changed = (await this.refreshFile(path)) || changed;
        return changed;
    }

    private noteInfo: NoteInfo = {
        basename: (path) => {
            const name = path.split('/').pop() ?? path;
            return name.replace(/\.md$/, '');
        },
        folder: (path) => path.split('/').slice(0, -1).join('/'),
        mtime: (path) => {
            const file = this.app.vault.getAbstractFileByPath(path);
            return file instanceof TFile ? file.stat.mtime : 0;
        },
        keptHeadings: (path) => keptIn(this.plugin.settings.keptHeadings[path], this.headingsOf(path))
    };

    private groupLabels(): GroupLabels {
        return {
            overdue: t('tasksTab.groups.overdue'),
            today: t('tasksTab.dates.today'),
            tomorrow: t('tasksTab.dates.tomorrow'),
            noDate: t('tasksTab.dates.noDate'),
            noPriority: t('tasksTab.priority.none'),
            priority: (level) => t(`tasksTab.priority.p${level}`),
            weekOf: (date) => t('tasksTab.groups.weekOf', { date })
        };
    }

    private dateWords(): DateWords {
        return {
            today: t('tasksTab.dates.today'),
            tomorrow: t('tasksTab.dates.tomorrow'),
            yesterday: t('tasksTab.dates.yesterday')
        };
    }

    private dateLabel(iso: string): DateLabel {
        return rowDateLabel(iso, isoToday(), this.dateWords(), dateLocale());
    }

    /**
     * A task's date and time as its row shows them, or null when there's
     * nothing to show: inside a day's own group only a time is worth showing.
     */
    private rowDue(task: Task, showDay: boolean): DateLabel | null {
        if (!task.date || (!showDay && !task.time)) return null;
        return dueLabel(task.date, task.time, {
            today: isoToday(),
            now: nowTime(),
            words: this.dateWords(),
            hour12: this.plugin.settings.taskTimeFormat === 'h:mma',
            showDay,
            locale: dateLocale()
        });
    }

    /** A time as rows and chips show it. */
    private timeLabel(time: string): string {
        return displayTime(time, this.plugin.settings.taskTimeFormat === 'h:mma', dateLocale());
    }

    /** A time as it's written into a note. */
    private formatTime(time: string): string {
        return formatTime(time, this.plugin.settings.taskTimeFormat);
    }

    /** Redraws the rows whose time today has just gone by. */
    private onClockTick(): void {
        const now = nowTime();
        if (now === this.clock) return;
        this.clock = now;
        if (!this.contentEl.isShown()) return;
        const today = isoToday();
        if ([...this.rowTasks.values()].some(task => task.date === today && task.time)) this.update();
    }

    private formatDate(iso: string): string {
        return moment(iso, 'YYYY-MM-DD').format(this.plugin.settings.taskDateFormat || 'YYYY-MM-DD');
    }

    private listTitle(ref: ListRef): string {
        if (ref.kind === 'note') return ref.path ? this.noteInfo.basename(ref.path) : t('tasksTab.lists.thisNote');
        return t(`tasksTab.lists.${ref.id}`);
    }

    private findTask(key: string | null): Task | undefined {
        if (!key) return undefined;
        return this.order.find(task => taskKey(task) === key) ?? this.allTasks.find(task => taskKey(task) === key);
    }

    /** The tasks a command acts on: the selection, or else the highlighted row. */
    private targets(): Task[] {
        if (this.selected.size > 0) {
            return this.order.filter(task => this.selected.has(taskKey(task)));
        }
        const highlighted = this.findTask(this.highlightKey);
        return highlighted ? [highlighted] : [];
    }

    // ── Layout ──────────────────────────────────────────────────────────

    private applyWidth(): void {
        const narrow = this.shell.clientWidth > 0 && this.shell.clientWidth < NARROW_PX;
        if (narrow !== this.narrow) {
            this.narrow = narrow;
            if (narrow) this.railHidden = true;
            else this.railHidden = this.readJson<boolean>(STORAGE.rail, false);
        }
        this.shell.toggleClass('is-narrow', this.narrow);
        this.shell.toggleClass('is-rail-hidden', this.railHidden);
        // Room for a toast in the bottom row, between the two sets of controls.
        this.main.toggleClass('is-roomy', this.main.clientWidth >= ROOMY_PX);
    }

    private toggleRail(): void {
        this.railHidden = !this.railHidden;
        if (!this.narrow) this.writeJson(STORAGE.rail, this.railHidden);
        this.shell.toggleClass('is-rail-hidden', this.railHidden);
    }

    private focusList(): void {
        // The column takes focus so the view's keys work straight away, and
        // never scrolls to do it.
        this.scroller?.focus({ preventScroll: true });
    }

    /**
     * The controls, along the bottom the way Oriko's are: the sidebar toggle
     * on the left, search, add and Display on the right, each its own glass
     * pill. The selection bar comes up between the two groups.
     */
    private renderTopbar(): void {
        const bar = this.topbar;
        bar.empty();
        const left = bar.createDiv({ cls: 'sh-controls-group' });
        this.barButton(left, 'panel-left', t('tasksTab.actions.toggleSidebar'), () => this.toggleRail());

        const right = bar.createDiv({ cls: 'sh-controls-group' });
        this.barButton(right, 'search', withShortcut(t('tasksTab.actions.search'), '⌘K'), () => this.openPalette());
        this.barButton(right, 'plus', withShortcut(t('tasksTab.actions.addTask'), 'Q'), () => this.openQuickAdd());
        this.newHeadingButton = this.barButton(right, 'heading', withShortcut(t('tasksTab.actions.newHeading'), '⌘⇧N'), () => this.startNewHeading());
        this.newHeadingButton.toggleClass('is-hidden', !this.canAddHeading());
        const display = this.barButton(right, 'sliders-horizontal', withShortcut(t('tasksTab.actions.display'), '⇧V'), (event) => this.openDisplayMenu(event.currentTarget as HTMLElement));
        display.addClass('sh-display-button');
    }

    private barButton(parent: HTMLElement, icon: string, tooltip: string, onClick: (event: MouseEvent) => void): HTMLElement {
        const button = parent.createEl('button', { cls: 'sh-control' });
        setIcon(button, icon);
        setTooltip(button, tooltip, { placement: 'top' });
        button.setAttr('aria-label', tooltip);
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            onClick(event);
        });
        return button;
    }

    // ── Rendering ───────────────────────────────────────────────────────

    /**
     * Rebuilds the list, and the rail when what it shows has changed.
     *
     * Only data changes come through here. Moving the highlight, selecting,
     * and opening or closing a card patch the one or two rows involved in
     * place, so they cost the same on a note with ten tasks as on one with a
     * thousand. With `animate`, the rows on screen glide to their new places;
     * only those are measured, so a long list moves as cheaply as a short one.
     *
     * With `settle` (completed tasks shown, hidden or moved to the bottom, by
     * the display menu or by a tick settling) the list answers quicker: rows
     * that go fade out where they stood while the rest close up, and
     * completed rows that change places fade across instead of sliding
     * through the open ones.
     */
    private render(animate = false, settle = false): void {
        if (!this.column) return;
        // A tab in the background redraws when it comes back to the front.
        if (!this.contentEl.isShown()) {
            this.dirty = true;
            return;
        }
        this.dirty = false;
        const today = isoToday();
        let before = animate && motionAllowed() ? capture(this.column, this.scroller) : null;
        const remap = this.flipRemap;
        this.flipRemap = null;
        if (before && remap) before = new Map([...before].map(([id, top]) => [remap.get(id) ?? id, top]));
        const leaving = before && settle ? snapshot(this.column, this.scroller, '[data-flip^="task:"]') : undefined;
        this.renderRail(today);
        this.renderMain(today);
        this.paintSelection(true);
        this.topbar.querySelector('.sh-display-button')?.toggleClass('has-changes', this.isDisplayChanged());
        this.newHeadingButton?.toggleClass('is-hidden', !this.canAddHeading());
        if (before) flip(this.column, this.scroller, before, leaving ? { move: 200, enterDelay: 50, leaving, dissolve: this.finishedFamilies() } : undefined);
        this.justChanged.clear();
    }

    /** The rows of every family whose top task is finished, the ones Completed at the bottom moves. */
    private finishedFamilies(): Set<string> {
        const ids = new Set<string>();
        let finished = false;
        for (const task of this.order) {
            if (task.indentLevel === 0) finished = !isOpenTask(task);
            if (finished) ids.add(`task:${taskKey(task)}`);
        }
        return ids;
    }

    private renderRail(today: string): void {
        // The rail only changes with the data, the list, or a fold.
        const signature = `${this.dataVersion}|${listKey(this.list)}|${this.list.kind === 'note' && this.list.follow ? 'follow' : ''}|${this.inSidebar() ? this.thisNote().path : 'away'}|${this.loaded}|${today}|${[...this.collapsed].filter(key => key.startsWith('area:')).join(',')}|${this.plugin.settings.pinnedNotes.join('\u0001')}|${JSON.stringify(this.plugin.settings.noteIcons)}`;
        if (signature === this.railSignature) return;
        this.railSignature = signature;

        const rail = this.rail;
        const scrollTop = rail.scrollTop;
        rail.empty();
        const indicator = rail.createDiv({ cls: 'sh-rail-indicator' });
        const counts = listCounts(this.allTasks, today, this.todaysDailyNote());

        const lists = rail.createDiv({ cls: 'sh-rail-lists' });
        const countFor: Partial<Record<SmartListId, number>> = {
            today: counts.today,
            'in-progress': counts.inProgress,
            questions: counts.questions
        };

        // This note sits on its own above the rest, the way Things keeps Inbox.
        if (this.inSidebar()) {
            const following = this.list.kind === 'note' && this.list.follow === true;
            const here = lists.createDiv({ cls: 'sh-rail-item is-this-note' });
            here.toggleClass('is-active', following);
            setIcon(here.createDiv({ cls: 'sh-rail-icon' }), 'file-text');
            here.createDiv({ cls: 'sh-rail-label', text: t('tasksTab.lists.thisNote') });
            const herePath = this.thisNote().path;
            if (herePath) here.dataset.path = herePath;
            const hereCount = this.loaded && herePath ? this.allTasks.filter(task => task.filePath === herePath && isOpenTask(task)).length : 0;
            if (hereCount) here.createDiv({ cls: 'sh-rail-count', text: String(hereCount) });
            here.addEventListener('click', () => this.setList(this.thisNote()));
            lists.createDiv({ cls: 'sh-rail-gap' });
        }

        SMART_LISTS.forEach((id, index) => {
            if (index === 3 || index === 5) lists.createDiv({ cls: 'sh-rail-gap' });
            const ref: ListRef = { kind: 'smart', id };
            const row = lists.createDiv({ cls: `sh-rail-item is-${id}` });
            row.toggleClass('is-active', sameList(ref, this.list));
            paintListIcon(row.createDiv({ cls: 'sh-rail-icon' }), id);
            row.createDiv({ cls: 'sh-rail-label', text: t(`tasksTab.lists.${id}`) });
            const count = this.loaded ? countFor[id] : undefined;
            if (count) {
                const badge = row.createDiv({ cls: 'sh-rail-count', text: String(count) });
                if (id === 'today' && counts.overdue > 0) badge.addClass('is-alert');
            }
            row.addEventListener('click', () => this.setList(ref));
        });

        // Pinned notes sit above the folders, in the order they were pinned,
        // and don't repeat in their folder below.
        const pinned = railPinned(this.plugin.settings.pinnedNotes, this.allTasks, this.noteInfo, path => this.app.vault.getAbstractFileByPath(path) instanceof TFile);
        const open = this.list.kind === 'note' && !this.list.follow && this.list.path && this.app.vault.getAbstractFileByPath(this.list.path) instanceof TFile ? this.list.path : undefined;
        const areas = railAreas(this.allTasks, this.noteInfo, new Set(pinned.map(note => note.path)), open);
        if (pinned.length > 0 || areas.length > 0) rail.createDiv({ cls: 'sh-rail-divider' });

        // A folder path never starts with a slash, so this key is the pins' own.
        const sections = [
            ...(pinned.length > 0 ? [{ key: 'area:/pinned', label: t('tasksTab.rail.pinned'), notes: pinned, pinned: true }] : []),
            ...areas.map(area => ({ key: `area:${area.folder}`, label: area.folder || t('tasksTab.rail.vaultRoot'), notes: area.notes, pinned: false }))
        ];
        for (const section of sections) {
            const areaKey = section.key;
            const collapsed = this.collapsed.has(areaKey);
            const header = rail.createDiv({ cls: 'sh-rail-area' });
            header.toggleClass('is-collapsed', collapsed);
            setIcon(header.createDiv({ cls: 'sh-rail-chevron' }), 'chevron-down');
            header.createDiv({ cls: 'sh-rail-area-label', text: section.label });
            header.addEventListener('click', () => {
                if (collapsed) this.collapsed.delete(areaKey);
                else this.collapsed.add(areaKey);
                this.writeJson(STORAGE.collapsed, [...this.collapsed]);
                this.renderRail(isoToday());
            });
            if (collapsed) continue;

            for (const note of section.notes) {
                const ref: ListRef = { kind: 'note', path: note.path };
                const row = rail.createDiv({ cls: 'sh-rail-item is-note' });
                row.dataset.path = note.path;
                row.toggleClass('is-pinned', section.pinned);
                row.toggleClass('is-active', sameList(ref, this.list));
                const icon = this.noteIcon(note.path);
                if (icon) setIcon(row.createDiv({ cls: 'sh-rail-icon' }), icon);
                else row.createDiv({ cls: 'sh-rail-icon is-note' });
                row.createDiv({ cls: 'sh-rail-label', text: note.name });
                if (note.open > 0) row.createDiv({ cls: 'sh-rail-count is-quiet', text: String(note.open) });
                row.addEventListener('click', () => this.setList(ref));
            }
        }

        // Lists and folders answer to Tab, Enter and Space as well as clicks.
        for (const item of Array.from(rail.querySelectorAll<HTMLElement>('.sh-rail-item, .sh-rail-area'))) {
            item.tabIndex = 0;
            item.setAttr('role', 'button');
            if (item.hasClass('is-active')) item.setAttr('aria-current', 'true');
            item.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                item.click();
            });
        }

        rail.scrollTop = scrollTop;
        this.placeIndicator(indicator);
    }

    /** Puts the rail's highlight behind the open list. */
    private placeIndicator(indicator: HTMLElement): void {
        const active = this.rail.querySelector<HTMLElement>('.sh-rail-item.is-active');
        if (!active) {
            indicator.addClass('is-hidden');
            return;
        }
        indicator.setCssProps({ top: `${active.offsetTop}px`, height: `${active.offsetHeight}px` });
    }

    private progress(): Map<string, { done: number; total: number }> {
        if (this.progressCache?.version !== this.dataVersion) {
            this.progressCache = { version: this.dataVersion, map: childProgress(this.allTasks) };
        }
        return this.progressCache.map;
    }

    private renderMain(today: string): void {
        const scrollTop = this.scroller.scrollTop;
        this.cardComponent?.unload();
        this.cardComponent = null;

        const column = this.column;
        column.empty();
        this.order = [];
        this.orderIndex = new Map();
        this.rowEls = new Map();
        this.rowTasks = new Map();
        this.rowGroups = new Map();
        this.rowSigs = new Map();
        this.groupSignature = '';

        const display = this.display();
        const tasks = tasksForList(this.allTasks, this.list, today, display, this.lingering, this.todaysDailyNote());
        const groups = buildGroups(tasks, this.list, today, display, this.groupLabels(), this.noteInfo, dateLocale(), this.lingering, this.todaysDailyNote());
        this.groupSignature = this.groupSignatureOf(groups);

        this.renderHeader(column, today);

        if (!this.loaded) {
            column.createDiv({ cls: 'sh-tasks-empty', text: t('tasksTab.empty.loading') });
            return;
        }

        // A note with no tasks still shows the headings kept in it.
        if (tasks.length === 0 && !groups.some(group => group.kind === 'heading')) {
            const empty = column.createDiv({ cls: 'sh-tasks-empty' });
            const icon = empty.createDiv({ cls: 'sh-tasks-empty-icon' });
            const waiting = this.list.kind === 'note' && !this.list.path;
            if (this.list.kind === 'smart') paintListIcon(icon, this.list.id);
            else setIcon(icon, waiting ? 'file-text' : 'check');
            empty.createDiv({ text: t(`tasksTab.empty.${this.list.kind === 'smart' ? this.list.id : waiting ? 'thisNote' : 'note'}`) });
            return;
        }

        const progress = this.progress();

        // The rows go in as a plan drawn in slices: enough to fill the screen
        // now, the rest over the next frames. A long list on first visit then
        // shows at once instead of blocking for every row it holds.
        type Step =
            | { kind: 'group'; group: TaskGroup; collapseKey: string; collapsed: boolean }
            | { kind: 'section'; title: string; line?: number }
            | { kind: 'task'; task: Task; group: TaskGroup };
        const steps: Step[] = [];
        let drawn = 0;
        let hidden = 0;
        for (const group of groups) {
            const collapseKey = `${listKey(this.list)}|${group.key}`;
            const collapsed = this.collapsed.has(collapseKey);
            steps.push({ kind: 'group', group, collapseKey, collapsed });
            if (collapsed) continue;
            for (const section of group.sections) {
                if (section.title) steps.push({ kind: 'section', title: section.title, line: section.line });
                for (const task of section.tasks) {
                    if (drawn >= this.rowCap) {
                        hidden++;
                        continue;
                    }
                    steps.push({ kind: 'task', task, group });
                    drawn++;
                }
            }
        }

        const generation = ++this.renderGeneration;
        let index = 0;
        let groupEl: HTMLElement = column;
        const step = (item: Step) => {
            if (item.kind === 'group') {
                groupEl = column.createDiv({ cls: `sh-group is-${item.group.kind}` });
                this.groupEls.set(groupEl, item.group);
                if (item.group.title) this.renderGroupHeader(groupEl, item.group, item.collapseKey, item.collapsed);
                if (!item.collapsed && item.group.count === 0 && item.group.add) this.renderAddRow(groupEl, item.group.add);
            } else if (item.kind === 'section') {
                const heading = groupEl.createDiv({ cls: 'sh-section-title', text: item.title });
                heading.setAttr('role', 'heading');
                heading.dataset.heading = item.title;
                if (item.line !== undefined) heading.dataset.line = String(item.line);
            } else {
                const key = taskKey(item.task);
                this.renderRow(groupEl, item.task, item.group, progress, display);
                this.orderIndex.set(key, this.order.length);
                this.order.push(item.task);
                if (key === this.expandedKey) this.expandRow(this.rowEls.get(key) as HTMLElement, item.task, false);
            }
        };
        const finish = () => {
            this.planPending = false;
            if (this.pendingReveal) window.requestAnimationFrame(() => {
                if (this.pendingReveal) this.revealAdded(this.pendingReveal.keys, this.pendingReveal.scroll);
            });
            if (hidden > 0) {
                const more = column.createEl('button', { cls: 'sh-show-more', text: t('tasksTab.showMore', { count: hidden }) });
                more.addEventListener('click', () => {
                    this.rowCap += ROW_CAP;
                    this.render();
                });
            }
            if (this.highlightKey && !this.rowEls.has(this.highlightKey)) this.highlightKey = null;
            for (const key of [...this.selected]) {
                if (!this.rowEls.has(key)) this.selected.delete(key);
            }
            if (this.expandedKey && !this.rowEls.has(this.expandedKey)) this.expandedKey = null;
            if (this.subtaskField && this.subtaskField.key !== this.expandedKey) this.subtaskField.close(false);
            this.paintSelection();
        };

        // First slice: until the screen (and the old scroll position) is covered.
        // Layout is measured every 20 rows, since measuring every row would
        // cost more than it saves.
        const needed = scrollTop + this.scroller.clientHeight + 400;
        while (index < steps.length) {
            step(steps[index++]);
            if (index % 20 === 0 && column.offsetHeight >= needed) break;
        }
        this.scroller.scrollTop = scrollTop;

        if (index >= steps.length) {
            finish();
            return;
        }
        this.planPending = true;
        const more = () => {
            if (generation !== this.renderGeneration) return;
            const sliceStart = performance.now();
            while (index < steps.length && performance.now() - sliceStart < 8) step(steps[index++]);
            if (index < steps.length) window.requestAnimationFrame(more);
            else finish();
        };
        window.requestAnimationFrame(more);
    }

    private renderHeader(column: HTMLElement, today: string): void {
        const header = column.createDiv({ cls: 'sh-tasks-header' });

        // One quiet line above the title that says where you are: the date on
        // Today, the folder (and a way into the note) on a note.
        const eyebrow = header.createDiv({ cls: 'sh-tasks-eyebrow' });
        if (this.list.kind === 'note' && this.list.path) {
            const folder = this.noteInfo.folder(this.list.path) || t('tasksTab.rail.vaultRoot');
            eyebrow.setText(this.list.follow ? `${t('tasksTab.lists.thisNote')} · ${folder}` : folder);
        } else if (this.list.kind === 'smart' && this.list.id === 'today') {
            eyebrow.setText(moment(today, 'YYYY-MM-DD').format(t('tasksTab.header.dateFormat')));
        }
        if (eyebrow.textContent === '') eyebrow.remove();

        const title = header.createEl('h1', { cls: 'sh-tasks-title' });
        const titleIcon = this.list.kind === 'note' && this.list.path ? this.noteIcon(this.list.path) : undefined;
        if (titleIcon) setIcon(title.createSpan({ cls: 'sh-title-icon' }), titleIcon);
        title.createSpan({ text: this.listTitle(this.list) });
        // A note's title opens the note; an arrow shows on hover to say so.
        if (this.list.kind === 'note' && this.list.path) {
            const path = this.list.path;
            title.addClass('is-link');
            setIcon(title.createSpan({ cls: 'sh-title-arrow' }), 'arrow-up-right');
            title.addEventListener('click', () => void this.openPath(path));
        }
    }

    /**
     * A group's header, as plain as a heading: the name, a quiet subtitle and
     * count, and the group's actions at the far end. Clicking the name folds
     * the group.
     */
    private renderGroupHeader(groupEl: HTMLElement, group: TaskGroup, collapseKey: string, collapsed: boolean): void {
        const header = groupEl.createDiv({ cls: 'sh-group-header' });
        header.dataset.flip = `group:${group.key}`;
        header.toggleClass('is-collapsed', collapsed);
        if (group.kind === 'priority') {
            const level = group.key.split(':')[1];
            if (level !== 'none') header.dataset.priority = level;
        }

        const label = header.createDiv({ cls: 'sh-group-label' });
        const groupIcon = group.kind === 'note' ? this.noteIcon(group.key.slice('note:'.length)) : undefined;
        if (groupIcon) setIcon(label.createDiv({ cls: 'sh-group-icon' }), groupIcon);
        label.createDiv({ cls: 'sh-group-title', text: group.title });
        if (group.subtitle) label.createDiv({ cls: 'sh-group-subtitle', text: group.subtitle });
        if (group.count > 0) label.createDiv({ cls: 'sh-group-count', text: String(group.count) });
        if (collapsed) setIcon(label.createDiv({ cls: 'sh-group-chevron' }), 'chevron-right');

        label.addEventListener('click', () => {
            if (collapsed) this.collapsed.delete(collapseKey);
            else this.collapsed.add(collapseKey);
            this.writeJson(STORAGE.collapsed, [...this.collapsed]);
            this.render(true);
        });

        const actions = header.createDiv({ cls: 'sh-group-actions' });
        if (group.kind === 'overdue') {
            const reschedule = actions.createEl('button', { cls: 'sh-link-button is-alert', text: t('tasksTab.actions.reschedule') });
            reschedule.addEventListener('click', (event) => {
                event.stopPropagation();
                const tasks = group.sections.flatMap(section => section.tasks);
                this.openPalette(this.dateStage(tasks));
            });
        }
        if (group.kind === 'note') {
            const open = actions.createEl('button', { cls: 'sh-task-action is-hover' });
            setIcon(open, 'arrow-right');
            open.setAttr('aria-label', t('tasksTab.actions.showNote'));
            open.addEventListener('click', (event) => {
                event.stopPropagation();
                this.setList({ kind: 'note', path: group.key.slice('note:'.length) });
            });
        }
        if (group.add) {
            const add = actions.createEl('button', { cls: 'sh-task-action is-hover' });
            setIcon(add, 'plus');
            add.setAttr('aria-label', t('tasksTab.actions.addHere'));
            const target = group.add;
            add.addEventListener('click', (event) => {
                event.stopPropagation();
                this.openQuickAdd(this.prefillFor(target));
            });
        }
    }

    /** An empty group invites a task instead of showing a zero. */
    private renderAddRow(groupEl: HTMLElement, target: AddTarget): void {
        const row = groupEl.createDiv({ cls: 'sh-add-row' });
        row.dataset.flip = `add:${JSON.stringify(target)}`;
        paintEmptyGlyph(row.createDiv({ cls: 'sh-add-glyph' }));
        row.createDiv({ cls: 'sh-add-label', text: t('tasksTab.actions.addHere') });
        row.addEventListener('click', () => this.openQuickAdd(this.prefillFor(target)));
    }

    private prefillFor(target: AddTarget): QuickAddPrefill {
        const destination = target.path
            ? { path: target.path, heading: target.heading, headingLine: target.headingLine }
            : this.defaultDestination() ?? undefined;
        return { destination, date: target.date, priority: target.priority };
    }

    /**
     * One row. Kept as light as a row can be: no listeners (the list handles
     * every click in one place), no tooltips, icons drawn by CSS, a glyph
     * cloned from a template, and a title cloned from the last time that
     * text was drawn. Its actions live in the right-click menu.
     */
    private renderRow(parent: HTMLElement, task: Task, group: TaskGroup, progress: Map<string, { done: number; total: number }>, display: DisplayOptions): void {
        const key = taskKey(task);
        const row = parent.createDiv({ cls: 'sh-task-row' });
        row.dataset.key = key;
        row.dataset.flip = `task:${key}`;
        // Drawn with its state, since a row from a later slice arrives after
        // the selection was painted.
        if (key === this.highlightKey) row.addClass('is-highlighted');
        if (this.selected.has(key)) row.addClass('is-selected');
        this.fillRow(row, task, group, progress, display);
        this.rowEls.set(key, row);
    }

    /** What a row shows, so an update can tell which rows actually changed. */
    private rowSignature(task: Task, group: TaskGroup, progress: Map<string, { done: number; total: number }>): string {
        const key = taskKey(task);
        const kids = progress.get(key);
        const due = this.rowDue(task, !datesShared(group));
        return [task.text, task.status, task.marker, task.priority, task.date, task.indentLevel, task.section,
            task.context.join('\u0001'), kids ? `${kids.done}/${kids.total}` : '', group.key, due ? `${due.text}\u0001${due.tone}` : ''].join('\u0002');
    }

    /** Draws a row's contents into its element, the first time or again in place. */
    private fillRow(row: HTMLElement, task: Task, group: TaskGroup, progress: Map<string, { done: number; total: number }>, display: DisplayOptions): void {
        const key = taskKey(task);
        row.setCssProps({ '--sh-indent': String(task.indentLevel) });
        row.toggleClass('is-resolved', !isOpenTask(task));
        row.dataset.status = statusOf(task);
        row.toggleClass('is-lingering', this.lingering.has(key));
        this.rowTasks.set(key, task);
        this.rowGroups.set(key, group);
        this.rowSigs.set(key, this.rowSignature(task, group, progress));

        // A checkbox already showing the new state stays attached while the
        // rest of the row is redrawn around it. Taking it out of the page and
        // putting it back would restart its pop, which read as a second tick.
        const glyph = createEl('button', { cls: 'sh-task-glyph' });
        glyph.setAttr('aria-label', isOpenTask(task) ? t(Platform.isMobile ? 'tasksTab.actions.complete' : 'tasksTab.actions.completeHint') : t('tasksTab.actions.reopen'));
        paintGlyph(glyph, task);
        const oldLine = row.querySelector<HTMLElement>(':scope > .sh-task-line');
        const oldGlyph = oldLine?.querySelector<HTMLElement>(':scope > .sh-task-glyph');
        let line: HTMLElement;
        if (oldLine && oldGlyph && ['status', 'priority', 'marker'].every(field => oldGlyph.dataset[field] === glyph.dataset[field])) {
            for (const child of Array.from(row.children)) {
                if (child !== oldLine) child.remove();
            }
            for (const child of Array.from(oldLine.children)) {
                if (child !== oldGlyph) child.remove();
            }
            line = oldLine;
        } else {
            row.empty();
            line = row.createDiv({ cls: 'sh-task-line' });
            line.appendChild(glyph);
            if (this.justChanged.has(key)) glyph.addClass('is-just-changed');
        }

        const body = line.createDiv({ cls: 'sh-task-body' });
        this.paintTitle(body.createDiv({ cls: 'sh-task-title task-text-content' }), task);

        const due = this.rowDue(task, !datesShared(group));
        const kids = progress.get(key);
        const crumb = breadcrumbFor(task, group.kind, this.noteInfo);
        if (due || kids || crumb) {
            const meta = body.createDiv({ cls: 'sh-task-meta' });
            if (due) meta.createSpan({ cls: `sh-meta-date is-${due.tone}`, text: due.text });
            if (kids) meta.createSpan({ cls: 'sh-meta-item is-progress', text: `${kids.done}/${kids.total}` });
            if (crumb) meta.createSpan({ cls: 'sh-meta-crumb', text: crumb });
        }

        // A task with notes says so with an icon at the end of its title's
        // line, as Things does, unless the notes show under it.
        if (task.context.length > 0 && !display.showContext) line.createSpan({ cls: 'sh-task-notes-icon' });
        if (display.showContext && task.context.length > 0) this.renderContextPreview(row, task);
    }

    /**
     * Brings the list up to date with the data without rebuilding it, when
     * every row is still where it was: a tick, a priority, a status, a note
     * edit. Only rows whose content changed are redrawn, in their own
     * elements, so nothing on screen blinks. Anything that moves rows (a new
     * date, a task leaving the list) falls back to a full rebuild.
     */
    private update(animate = false, settle = false): void {
        if (!this.patchInPlace()) this.render(animate, settle);
        this.justChanged.clear();
    }

    private patchInPlace(): boolean {
        if (!this.column || !this.loaded || this.planPending || this.order.length === 0 || !this.contentEl.isShown()) return false;
        const today = isoToday();
        const display = this.display();
        const tasks = tasksForList(this.allTasks, this.list, today, display, this.lingering, this.todaysDailyNote());
        const groups = buildGroups(tasks, this.list, today, display, this.groupLabels(), this.noteInfo, dateLocale(), this.lingering, this.todaysDailyNote());
        if (this.groupSignatureOf(groups) !== this.groupSignature) return false;

        const next: Array<{ task: Task; group: TaskGroup }> = [];
        for (const group of groups) {
            if (this.collapsed.has(`${listKey(this.list)}|${group.key}`)) continue;
            for (const section of group.sections) {
                for (const task of section.tasks) {
                    if (next.length >= this.rowCap) break;
                    next.push({ task, group });
                }
            }
        }
        if (next.length !== this.order.length) return false;
        for (let i = 0; i < next.length; i++) {
            if (taskKey(next[i].task) !== taskKey(this.order[i])) return false;
        }

        const progress = this.progress();
        next.forEach(({ task, group }, i) => {
            const key = taskKey(task);
            this.order[i] = task;
            const row = this.rowEls.get(key);
            if (!row) return;
            row.toggleClass('is-lingering', this.lingering.has(key));
            const signature = this.rowSignature(task, group, progress);
            // A name or notes being edited keep their field; the save finds the
            // line again. Notes count only while focused, since a save runs
            // with the blurred editor still on the page.
            const notesEditor = row.querySelector('.sh-card-editor');
            const editing = row.querySelector('.sh-title-editor') !== null || (notesEditor !== null && notesEditor.contains(document.activeElement));
            if ((signature === this.rowSigs.get(key) && !this.justChanged.has(key)) || editing) {
                this.rowTasks.set(key, task);
                return;
            }
            this.fillRow(row, task, group, progress, display);
            if (this.justChanged.has(key)) row.querySelector('.sh-task-glyph')?.addClass('is-just-changed');
            if (key === this.expandedKey) this.expandRow(row, task, false);
        });

        this.renderRail(today);
        this.paintSelection();
        return true;
    }

    /** The groups as drawn: their keys, counts and folds. */
    private groupSignatureOf(groups: TaskGroup[]): string {
        return groups.map(group => `${group.key}:${group.count}:${this.collapsed.has(`${listKey(this.list)}|${group.key}`) ? 1 : 0}`).join('|');
    }

    private renderContextPreview(row: HTMLElement, task: Task): void {
        const preview = row.createDiv({ cls: 'sh-task-context' });
        preview.setText(task.context.map(line => line.trim().replace(/^[-*+]\s+(\[.\]\s+)?/, '')).join(' · '));
    }

    /** A task's title, drawn once per distinct text and cloned after that. */
    private paintTitle(el: HTMLElement, task: Task): void {
        const cacheKey = `${this.plugin.settings.hideTasksPluginMetadata ? 1 : 0}\u0000${task.dateText ?? ''}\u0000${task.text}`;
        let template = this.titleCache.get(cacheKey);
        if (!template) {
            const scratch = createDiv();
            this.renderer.renderTaskText(scratch, task);
            template = createFragment();
            template.append(...Array.from(scratch.childNodes));
            if (this.titleCache.size > 5000) this.titleCache.clear();
            this.titleCache.set(cacheKey, template);
        }
        el.appendChild(template.cloneNode(true));
    }

    /** The one set of hover buttons, moved onto whichever row wants them. */
    /** Every click in the list, handled in one place. */
    private onListClick(event: MouseEvent): void {
        const target = event.target as HTMLElement;

        const link = target.closest<HTMLElement>('a.internal-link');
        if (link) {
            const href = link.dataset.href ?? link.getAttr('href') ?? '';
            if (href && !/^https?:/.test(href)) {
                event.preventDefault();
                const row = link.closest<HTMLElement>('.sh-task-row');
                const source = row ? this.rowTasks.get(row.dataset.key ?? '')?.filePath ?? '' : '';
                void this.app.workspace.openLinkText(href, source, event.metaKey || event.ctrlKey);
            }
            return;
        }
        if (target.closest('a, textarea, .sh-task-card')) return;

        const row = target.closest<HTMLElement>('.sh-task-row');
        if (!row) {
            if (target === this.column || target === this.scroller) {
                this.selected.clear();
                this.paintSelection();
            }
            return;
        }
        const key = row.dataset.key ?? '';
        const task = this.rowTasks.get(key);
        if (!task) return;

        if (target.closest('.sh-task-glyph')) {
            this.highlightKey = key;
            if (event.altKey) void this.setStatus([task], 'cancelled');
            else void this.toggleComplete([task]);
            return;
        }

        if (target.closest('.sh-meta-crumb')) {
            this.setList({ kind: 'note', path: task.filePath });
            this.highlightKey = key;
            this.paintSelection();
            return;
        }

        // The open task's name edits in place.
        if (key === this.expandedKey && target.closest('.sh-task-title') && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
            this.editTitle(row, task);
            return;
        }

        this.clickRow(task, event);
    }

    private onListDoubleClick(event: MouseEvent): void {
        // The first click of this double-click already opened the card.
        if (Date.now() - this.cardByClickAt < 600) return;
        const target = event.target as HTMLElement;
        if (target.closest('a, button, textarea, .sh-task-card')) return;
        const row = target.closest<HTMLElement>('.sh-task-row');
        const task = row ? this.rowTasks.get(row.dataset.key ?? '') : undefined;
        if (task) this.toggleExpanded(task);
    }

    /**
     * A note in the rail pins to the top of it, or unpins. A pinned note
     * also moves up or down, for reordering without dragging.
     */
    private onRailContextMenu(event: MouseEvent): void {
        const path = (event.target as HTMLElement).closest<HTMLElement>('.sh-rail-item.is-note')?.dataset.path;
        if (!path) return;
        event.preventDefault();
        const pinned = this.plugin.settings.pinnedNotes.includes(path);
        const items: GlassMenuItem[] = [];
        if (pinned) {
            const shown = Array.from(this.rail.querySelectorAll<HTMLElement>('.sh-rail-item.is-pinned')).map(row => row.dataset.path ?? '');
            const index = shown.indexOf(path);
            if (index > 0) items.push({ label: t('tasksTab.actions.moveUp'), icon: 'arrow-up', run: () => this.reorderPin(path, shown[index - 1]) });
            if (index !== -1 && index < shown.length - 1) items.push({ label: t('tasksTab.actions.moveDown'), icon: 'arrow-down', run: () => this.reorderPin(path, shown[index + 2] ?? null) });
        }
        const noteItems = this.noteMenuItems(path);
        if (items.length > 0) noteItems[0] = { ...noteItems[0], divider: true };
        this.closeMenu();
        this.glassMenu.showAtEvent(event, [...items, ...noteItems], () => this.focusList());
    }

    /** What a note's menu offers wherever the tab shows the note: pin it, and give it an icon. */
    private noteMenuItems(path: string): GlassMenuItem[] {
        const pinned = this.plugin.settings.pinnedNotes.includes(path);
        const icon = this.noteIcon(path);
        const items: GlassMenuItem[] = [
            { label: t(pinned ? 'tasksTab.actions.unpin' : 'tasksTab.actions.pin'), icon: pinned ? 'pin-off' : 'pin', run: () => void this.togglePinned(path) },
            { label: t('tasksTab.actions.chooseIcon'), icon: icon ?? 'smile-plus', run: () => this.chooseNoteIcon(path) }
        ];
        if (icon) items.push({ label: t('tasksTab.actions.removeIcon'), icon: 'x', run: () => void this.setNoteIcon(path, null) });
        return items;
    }

    /** The icon chosen for a note, if any. */
    private noteIcon(path: string): string | undefined {
        return this.plugin.settings.noteIcons[path];
    }

    /** Opens the icon picker for a note. */
    private chooseNoteIcon(path: string): void {
        this.closeMenu();
        this.palette.close();
        this.iconPicker.open(this.noteInfo.basename(path), this.noteIcon(path), (icon) => void this.setNoteIcon(path, icon), () => this.focusList());
    }

    /** Gives a note an icon, or takes it away with null, and redraws everywhere it shows. */
    private async setNoteIcon(path: string, icon: string | null): Promise<void> {
        const icons = { ...this.plugin.settings.noteIcons };
        if (icon) icons[path] = icon;
        else delete icons[path];
        this.plugin.settings.noteIcons = icons;
        this.render();
        await this.plugin.saveSettings();
    }

    /** Moves a pinned note in front of another, or to the end of the pins. */
    private reorderPin(path: string, before: string | null): void {
        this.plugin.settings.pinnedNotes = movePin(this.plugin.settings.pinnedNotes, path, before);
        this.renderRail(isoToday());
        void this.plugin.saveSettings();
    }

    // ── New notes ───────────────────────────────────────────────────────

    /** Opens the New note panel over the list. */
    openNewNote(): void {
        this.palette.close();
        this.closeMenu();
        if (this.quickAdd.isOpen) this.quickAdd.close(true);
        if (this.narrow && !this.railHidden) this.toggleRail();
        this.newNote.open();
    }

    /**
     * The folder a new note starts in: none, unless Obsidian's "Default
     * location for new notes" names a folder. "Same folder as current file"
     * has no current file to go by here, so it starts at the top too.
     */
    private defaultNoteFolder(): string {
        return folderOf(this.app.fileManager.getNewFileParent('').path);
    }

    /** The note already at this path, in any capitalisation, since some systems treat them as one. */
    private existingNote(path: string): TFile | null {
        const wanted = path.toLowerCase();
        return this.app.vault.getMarkdownFiles().find(file => file.path.toLowerCase() === wanted) ?? null;
    }

    /** The folder picker for the New note panel: no folder first, then every folder. */
    private pickFolder(done: (folder: string) => void, current: string): void {
        const folders = this.app.vault.getAllFolders(false).map(folder => folder.path)
            .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
        const row = (path: string): PaletteItem => ({
            id: `folder:${path}`,
            section: '',
            icon: path ? 'folder' : 'folder-x',
            label: path ? path.split('/').pop() ?? path : t('tasksTab.newNote.noFolder'),
            sublabel: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : undefined,
            keywords: path,
            detail: path === current ? '✓' : undefined,
            run: () => done(path)
        });
        this.palette.open({
            placeholder: '',
            sections: [],
            items: () => [],
            onClose: () => this.newNote.reveal()
        }, {
            title: t('tasksTab.newNote.folderTitle'),
            placeholder: t('tasksTab.newNote.folderPlaceholder'),
            items: () => [row(''), ...folders.map(row)]
        });
    }

    /** Makes an empty note, or says it couldn't. */
    private async createNote(path: string): Promise<TFile | null> {
        try {
            return await this.app.vault.create(path, '');
        } catch {
            this.toast(t('tasksTab.notices.noteNotCreated'), false);
            return null;
        }
    }

    /** The note picker's row for making a note named in the query, when no note has that name. */
    private newNoteRows(query: string, done: (destination: Destination) => void): PaletteItem[] {
        const name = cleanNoteName(query);
        if (!name) return [];
        const lower = name.toLowerCase();
        if (this.app.vault.getMarkdownFiles().some(file => file.basename.toLowerCase() === lower)) return [];
        const folder = this.defaultNoteFolder();
        const path = normalizePath(newNotePath(folder, name));
        return [{
            id: 'new-note',
            section: '',
            icon: 'file-plus',
            label: t('tasksTab.quickAdd.createNote', { note: name }),
            sublabel: folder || t('tasksTab.rail.vaultRoot'),
            run: () => void this.createNote(path).then(file => {
                if (file) done({ path: file.path });
            })
        }];
    }

    /** Pins a note to the top of the rail, or unpins it. */
    private async togglePinned(path: string): Promise<void> {
        this.plugin.settings.pinnedNotes = togglePin(this.plugin.settings.pinnedNotes, path);
        await this.plugin.saveSettings();
        this.renderRail(isoToday());
    }

    private onListContextMenu(event: MouseEvent): void {
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea')) return;
        const note = this.noteAt(target);
        if (note) {
            event.preventDefault();
            this.closeMenu();
            this.glassMenu.showAtEvent(event, this.noteMenuItems(note), () => this.focusList());
            return;
        }
        const heading = this.headingAt(target);
        if (heading) {
            event.preventDefault();
            this.closeMenu();
            this.glassMenu.showAtEvent(event, this.headingMenuItems(heading), () => this.focusList());
            return;
        }
        const row = target.closest<HTMLElement>('.sh-task-row');
        const key = row?.dataset.key ?? '';
        const task = this.rowTasks.get(key);
        if (!task) return;
        event.preventDefault();
        if (!this.selected.has(key)) {
            this.selected.clear();
            this.highlightKey = key;
            this.paintSelection();
        }
        this.showRowMenu(task, event);
    }

    /**
     * The open card: the task's notes, rendered by Obsidian (so every bit of
     * Markdown works) and editable in place, then its fields.
     */
    private renderCard(row: HTMLElement, task: Task): HTMLElement {
        const card = row.createDiv({ cls: 'sh-task-card' });
        const notes = card.createDiv({ cls: 'sh-card-notes' });
        this.paintNotes(notes, task);

        const fields = card.createDiv({ cls: 'sh-card-fields' });
        const date = this.rowDue(task, true);
        this.cardField(fields, 'calendar', date ? date.text : t('tasksTab.actions.addDate'), date?.tone, () => this.openPalette(this.dateStage([task])));
        this.cardField(fields, 'flag', task.priority ? `P${task.priority}` : t('tasksTab.quickAdd.priority'), undefined, () => this.openPalette(this.priorityStage([task])))
            .dataset.priority = task.priority ? String(task.priority) : '';
        this.cardField(fields, 'circle-dot', this.statusLabel(task), undefined, () => this.openPalette(this.statusStage([task])));
        this.cardField(fields, 'corner-down-right', t('tasksTab.actions.addSubtask'), undefined, () => this.addSubtask(task));

        const where = card.createDiv({ cls: 'sh-card-where' });
        setIcon(where.createSpan({ cls: 'sh-meta-icon' }), 'file-text');
        const crumb = task.section ? `${this.noteInfo.basename(task.filePath)} › ${task.section}` : this.noteInfo.basename(task.filePath);
        const link = where.createEl('a', { cls: 'sh-card-link', text: crumb });
        link.addEventListener('click', (event) => {
            event.preventDefault();
            void this.openTask(task);
        });
        where.createSpan({ cls: 'sh-key-hint', text: '↵' });

        // A subtask being typed survives the card being drawn again.
        const field = this.subtaskField;
        if (field?.key === taskKey(task)) {
            card.insertBefore(field.el, where);
            field.focus();
        }
        return card;
    }

    /**
     * The notes in Obsidian's own editor, as a note edits. Where that editor
     * can't be had, rendered Markdown that a click (not on a link) turns
     * into a text box.
     */
    private paintNotes(notes: HTMLElement, task: Task): void {
        notes.empty();
        notes.removeClass('is-editing');
        notes.onclick = null;
        this.cardComponent?.unload();
        this.cardComponent = null;

        const markdown = notesText(task.context);
        if (this.liveNotes(notes, task, markdown)) return;
        if (markdown.trim() === '') {
            notes.createDiv({ cls: 'sh-card-empty', text: t('tasksTab.card.addNotes') });
        } else {
            const body = notes.createDiv({ cls: 'sh-card-context markdown-rendered' });
            this.cardComponent = new Component();
            this.cardComponent.load();
            void MarkdownRenderer.render(this.app, markdown, body, task.filePath, this.cardComponent);
        }

        notes.onclick = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (target.closest('a, input, button, .sh-card-editor')) return;
            this.editNotes(notes, task);
        };
    }

    /**
     * The notes in Obsidian's editor, ready to type in where they're clicked.
     * They save when the editor loses focus (not when Obsidian does, so
     * switching apps keeps the cursor), when the card closes or redraws, and
     * at once for a change made without typing, like a ticked checkbox.
     * Returns false when the editor isn't available.
     */
    private liveNotes(notes: HTMLElement, task: Task, original: string): boolean {
        let saved = original;
        let editor: NotesEditor | null = null;
        const save = () => {
            const markdown = editor?.value;
            if (markdown === undefined || markdown.replace(/\s+$/, '') === saved.replace(/\s+$/, '')) return;
            saved = markdown;
            void this.saveNotes(task, markdown);
        };
        editor = createNotesEditor(this.app, notes, {
            value: original,
            sourcePath: task.filePath,
            placeholder: t('tasksTab.card.addNotes'),
            cls: 'sh-card-editor is-live',
            onDone: () => this.focusList(),
            onBlur: () => {
                if (document.hasFocus()) save();
            },
            onChange: () => {
                if (!editor?.hasFocus()) save();
            }
        });
        if (!editor) return false;
        const live = editor;
        notes.addClass('is-live');
        this.cardComponent = new Component();
        this.cardComponent.load();
        this.cardComponent.register(() => {
            save();
            live.destroy();
        });
        return true;
    }

    /**
     * Notes edited as plain Markdown. Enter continues a list, Tab and
     * Shift-Tab indent, ⌘B and ⌘I wrap the selection, and ⌘↵, Escape or
     * clicking away saves.
     */
    private editNotes(notes: HTMLElement, task: Task): void {
        if (notes.hasClass('is-editing')) return;
        notes.empty();
        notes.addClass('is-editing');
        this.cardComponent?.unload();
        this.cardComponent = null;

        const original = notesText(task.context);
        const editor = notes.createEl('textarea', { cls: 'sh-card-editor' });
        editor.value = original;
        editor.placeholder = t(Platform.isMobile ? 'tasksTab.card.notesPlaceholderTouch' : 'tasksTab.card.notesPlaceholder');
        editor.spellcheck = true;
        const fit = () => {
            editor.setCssProps({ height: 'auto' });
            editor.setCssProps({ height: `${editor.scrollHeight}px` });
        };

        let done = false;
        // ⌘↵, Escape, ⌘B and ⌘I are caught at the window, where Obsidian's
        // own hotkeys listen: some of them (⌘↵ toggles a checkbox) would
        // otherwise be claimed before the keystroke reaches the editor.
        const onWindowKey = (event: KeyboardEvent) => {
            if (document.activeElement !== editor) return;
            const mod = event.metaKey || event.ctrlKey;
            if (event.key === 'Escape' || (mod && event.key === 'Enter')) {
                event.preventDefault();
                event.stopImmediatePropagation();
                void finish().then(() => this.focusList());
            } else if (mod && !event.shiftKey && !event.altKey && (event.key === 'b' || event.key === 'i')) {
                event.preventDefault();
                event.stopImmediatePropagation();
                wrapSelection(editor, event.key === 'b' ? '**' : '*');
            }
        };
        window.addEventListener('keydown', onWindowKey, true);

        const finish = async () => {
            if (done) return;
            done = true;
            window.removeEventListener('keydown', onWindowKey, true);
            const markdown = editor.value;
            if (markdown.replace(/\s+$/, '') === original.replace(/\s+$/, '')) {
                this.paintNotes(notes, task);
                return;
            }
            await this.saveNotes(task, markdown);
        };

        editor.addEventListener('input', fit);
        editor.addEventListener('blur', () => void finish());
        editor.addEventListener('keydown', (event) => {
            const mod = event.metaKey || event.ctrlKey;
            if (mod) return;
            if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && continueList(editor)) {
                event.preventDefault();
                fit();
                return;
            }
            if (event.key === 'Tab') {
                event.preventDefault();
                indentSelection(editor, event.shiftKey);
                fit();
            }
        });

        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
        fit();
    }

    private async saveNotes(task: Task, markdown: string): Promise<void> {
        const change = await this.writer.setNotes(task, markdown);
        await this.refreshFile(task.filePath);
        this.update();
        if (!change) return;
        const label = t('tasksTab.notices.notesSaved', { task: truncate(this.plainText(task), 40) });
        this.undoStack.push({
            label,
            undo: async () => {
                await this.writer.undoRange(change);
                await this.refreshFile(change.path);
                this.update();
            }
        });
    }

    /**
     * The open task's name, edited in place as plain text. ↵ or clicking
     * away saves and Escape puts it back. The date and a sync marker at the
     * end of the line stay where they are.
     */
    private editTitle(row: HTMLElement, task: Task): void {
        const title = row.querySelector<HTMLElement>(':scope > .sh-task-line .sh-task-title');
        if (!title) return;
        const original = editableTitle(task.text, task.dateText);
        const editor = createEl('textarea', { cls: 'sh-title-editor' });
        editor.value = original;
        editor.rows = 1;
        editor.spellcheck = true;
        editor.setAttr('enterkeyhint', 'done');
        if (this.plugin.settings.capitalizeTasks) editor.setAttr('autocapitalize', 'words');
        title.replaceWith(editor);
        const fit = () => {
            editor.setCssProps({ height: 'auto' });
            editor.setCssProps({ height: `${editor.scrollHeight}px` });
        };

        let done = false;
        // Caught at the window, where Obsidian's own hotkeys listen, so
        // Escape and ⌘↵ reach the field first.
        const onWindowKey = (event: KeyboardEvent) => {
            if (document.activeElement !== editor || event.isComposing) return;
            if (event.key === 'Escape' || event.key === 'Enter') {
                event.preventDefault();
                event.stopImmediatePropagation();
                void finish(event.key === 'Enter').then(() => this.focusList());
            }
        };
        window.addEventListener('keydown', onWindowKey, true);

        const finish = async (save: boolean) => {
            if (done) return;
            done = true;
            window.removeEventListener('keydown', onWindowKey, true);
            const typed = editor.value.replace(/\s+/g, ' ').trim();
            const words = this.plugin.settings.capitalizeTasks ? titleCase(typed, { final: true }) : typed;
            const changed = save && words !== '' && words !== original;
            if (changed) title.setText(words);
            if (editor.isConnected) editor.replaceWith(title);
            if (changed) await this.renameTask(task, words);
        };

        editor.addEventListener('input', (event) => {
            if (this.plugin.settings.capitalizeTasks && !(event as InputEvent).isComposing) titleCaseTyped(editor);
            fit();
        });
        editor.addEventListener('blur', () => void finish(true));
        editor.focus();
        editor.select();
        fit();
    }

    private async renameTask(task: Task, words: string): Promise<void> {
        const text = withTitle(task.text, task.dateText, words);
        await this.write([task], t('tasksTab.notices.renamed', { task: truncate(words, 40) }), line => withText(line, text));
    }

    /** Opens a task's card with its name ready to edit, for R. */
    private startRename(task: Task): void {
        const key = taskKey(task);
        this.selected.clear();
        this.highlightKey = key;
        if (this.expandedKey !== key) this.setExpanded(key);
        this.paintSelection();
        this.scrollToRow(key);
        const row = this.rowEls.get(key);
        if (row) this.editTitle(row, task);
    }

    /** A slash date like 3/4 reads the way the vault writes its dates: day first for DD/MM/YYYY. */
    private syncDateOrder(): void {
        const format = (this.plugin.settings.taskDateFormat || 'YYYY-MM-DD').toUpperCase();
        const day = format.indexOf('D');
        const month = format.indexOf('M');
        setSlashDayFirst(day !== -1 && month !== -1 && day < month);
    }

    /** Opens the task's card with a field in it for typing subtasks. */
    private addSubtask(task: Task): void {
        this.syncDateOrder();
        const key = taskKey(task);
        if (this.subtaskField?.key === key) {
            this.subtaskField.focus();
            return;
        }
        this.subtaskField?.close(false);
        const field = new SubtaskField(key, {
            today: () => isoToday(),
            formatDate: (iso) => this.formatDate(iso),
            formatTime: (time) => this.formatTime(time),
            capitalize: () => this.plugin.settings.capitalizeTasks,
            submit: (lines) => {
                // The task as it is now, in case it was renamed since.
                const parent = this.findTask(key) ?? task;
                return this.addLines(lines, {
                    path: parent.filePath,
                    parent: { line: parent.lineNumber, text: parent.text, title: this.plainText(parent) }
                });
            },
            onClose: (byKey) => {
                if (this.subtaskField === field) this.subtaskField = null;
                if (byKey) this.focusList();
            }
        });
        this.subtaskField = field;

        if (this.expandedKey === key) {
            const card = this.rowEls.get(key)?.querySelector<HTMLElement>('.sh-task-card');
            if (card) {
                card.insertBefore(field.el, card.querySelector('.sh-card-where'));
                field.focus();
            }
        } else {
            this.selected.clear();
            this.highlightKey = key;
            this.setExpanded(key);
            this.paintSelection();
            this.scrollToRow(key);
        }
        if (field.el.isConnected && motionAllowed()) {
            field.el.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: EASE });
        }
    }

    private cardField(parent: HTMLElement, icon: string, label: string, tone: string | undefined, run: () => void): HTMLElement {
        const button = parent.createEl('button', { cls: 'sh-chip' });
        if (tone) button.addClass(`is-${tone}`);
        setIcon(button.createSpan({ cls: 'sh-chip-icon' }), icon);
        button.createSpan({ cls: 'sh-chip-label', text: label });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            run();
        });
        return button;
    }

    // ── Selection and highlight ─────────────────────────────────────────

    private clickRow(task: Task, event: MouseEvent): void {
        const key = taskKey(task);
        if (event.metaKey || event.ctrlKey) {
            if (this.selected.has(key)) this.selected.delete(key);
            else this.selected.add(key);
            this.anchorKey = key;
        } else if (event.shiftKey && this.anchorKey) {
            this.selectRange(this.anchorKey, key);
        } else {
            // A second, separate click on the highlighted task opens its card.
            const again = this.highlightKey === key && this.selected.size === 0 && event.detail === 1;
            this.selected.clear();
            this.anchorKey = key;
            if (again) {
                this.cardByClickAt = Date.now();
                this.toggleExpanded(task);
                this.focusList();
                return;
            }
            if (event.detail === 1 && this.expandedKey === null) this.hintCard();
        }
        this.highlightKey = key;
        this.paintSelection();
        this.focusList();
    }

    /** The first click on a task says, once, how to open it and where its actions are. */
    private hintCard(): void {
        if (this.readJson<boolean>(STORAGE.cardHint, false)) return;
        // Held a beat, so the first click of a double-click doesn't explain itself.
        window.setTimeout(() => {
            if (this.expandedKey !== null || this.readJson<boolean>(STORAGE.cardHint, false)) return;
            this.writeJson(STORAGE.cardHint, true);
            this.toast(t(Platform.isMobile ? 'tasksTab.hints.openCardTouch' : 'tasksTab.hints.openCard'), false);
        }, 450);
    }

    private selectRange(fromKey: string, toKey: string): void {
        const from = this.orderIndex.get(fromKey);
        const to = this.orderIndex.get(toKey);
        if (from === undefined || to === undefined) return;
        const [start, end] = from < to ? [from, to] : [to, from];
        for (let i = start; i <= end; i++) this.selected.add(taskKey(this.order[i]));
    }

    /**
     * Repaints the highlight and the selection by touching only the rows
     * whose state changed. `fresh` is for right after a rebuild, when no row
     * carries any state yet.
     */
    private paintSelection(fresh = false): void {
        if (fresh) {
            this.paintedHighlight = null;
            this.paintedSelection = new Set();
        }
        if (this.paintedHighlight !== this.highlightKey) {
            if (this.paintedHighlight) this.rowEls.get(this.paintedHighlight)?.removeClass('is-highlighted');
            const row = this.highlightKey ? this.rowEls.get(this.highlightKey) : undefined;
            row?.addClass('is-highlighted');
            this.paintedHighlight = this.highlightKey;
        }
        const changed: HTMLElement[] = [];
        for (const key of this.paintedSelection) {
            if (this.selected.has(key)) continue;
            const row = this.rowEls.get(key);
            row?.removeClass('is-selected');
            if (row) changed.push(row);
        }
        for (const key of this.selected) {
            if (this.paintedSelection.has(key)) continue;
            const row = this.rowEls.get(key);
            row?.addClass('is-selected');
            if (row) changed.push(row);
        }
        // A row's join depends on the row after it, so the row before each
        // change is repainted too.
        for (const row of changed) {
            paintRun(row, 'is-selected');
            paintRun(row.previousElementSibling, 'is-selected');
        }
        this.paintedSelection = new Set(this.selected);
        this.column?.toggleClass('has-expanded', this.expandedKey !== null && this.rowEls.has(this.expandedKey));
        this.renderBulkbar();
    }

    private moveHighlight(delta: number, extend: boolean): void {
        if (this.order.length === 0) return;
        const current = this.highlightKey ? this.orderIndex.get(this.highlightKey) ?? -1 : -1;
        const next = current === -1 ? (delta > 0 ? 0 : this.order.length - 1) : Math.max(0, Math.min(this.order.length - 1, current + delta));
        const nextKey = taskKey(this.order[next]);

        if (extend) {
            if (!this.anchorKey) this.anchorKey = this.highlightKey ?? nextKey;
            this.selected.clear();
            this.selectRange(this.anchorKey, nextKey);
        } else {
            this.anchorKey = nextKey;
        }

        this.highlightKey = nextKey;
        // The card follows the highlight, the way Todoist's ▲▼ step through tasks.
        if (this.expandedKey !== null && !extend) this.setExpanded(nextKey);
        this.paintSelection();
        this.scrollToRow(nextKey);
    }

    private scrollToRow(key: string): void {
        const row = this.rowEls.get(key);
        if (!row) return;
        const scroller = this.scroller;
        const top = row.offsetTop - 24;
        // Room under the row for the floating controls, which sit higher on a
        // phone, above Obsidian's nav bar.
        const controls = scroller.getBoundingClientRect().bottom - this.topbar.getBoundingClientRect().top;
        const bottom = row.offsetTop + row.offsetHeight + Math.max(110, controls + 24);
        if (top < scroller.scrollTop) scroller.scrollTop = top;
        else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = bottom - scroller.clientHeight;
    }

    private toggleExpanded(task?: Task): void {
        const target = task ?? this.findTask(this.highlightKey);
        if (!target) return;
        const key = taskKey(target);
        this.highlightKey = key;
        this.setExpanded(this.expandedKey === key ? null : key);
        this.paintSelection();
        this.scrollToRow(key);
    }

    /**
     * Opens one row into its card and closes the last, in place. Nothing
     * else in the list is touched, so this is instant on any page.
     */
    private setExpanded(key: string | null): void {
        if (this.expandedKey === key) return;
        const previous = this.expandedKey ? this.rowEls.get(this.expandedKey) : undefined;
        const previousTask = this.expandedKey ? this.rowTasks.get(this.expandedKey) : undefined;
        if (previous && previousTask) this.collapseRow(previous, previousTask);
        this.expandedKey = key;
        const row = key ? this.rowEls.get(key) : undefined;
        const task = key ? this.rowTasks.get(key) : undefined;
        if (row && task) {
            this.expandRow(row, task, true);
            this.writeJson(STORAGE.cardHint, true);
        }
        this.column.toggleClass('has-expanded', row !== undefined);
    }

    private expandRow(row: HTMLElement, task: Task, animate: boolean): void {
        row.addClass('is-expanded');
        row.querySelector('.sh-task-context')?.remove();
        const card = this.renderCard(row, task);
        if (animate && motionAllowed()) {
            card.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: EASE });
            row.animate([{ transform: 'scale(0.99)' }, { transform: 'none' }], { duration: 200, easing: EASE });
        }
    }

    private collapseRow(row: HTMLElement, task: Task): void {
        // A note still being edited saves as the card closes, and so does a
        // subtask still being typed.
        const editor = row.querySelector<HTMLTextAreaElement>('.sh-card-editor');
        if (editor) editor.blur();
        if (this.subtaskField?.key === taskKey(task)) void this.subtaskField.commit();
        row.removeClass('is-expanded');
        row.querySelector('.sh-task-card')?.remove();
        this.cardComponent?.unload();
        this.cardComponent = null;
        if (this.display().showContext && task.context.length > 0) this.renderContextPreview(row, task);
    }

    // ── Keyboard ────────────────────────────────────────────────────────

    private handleKey(event: KeyboardEvent): void {
        if (this.app.workspace.getActiveViewOfType(TasksTabView) !== this) return;
        if (this.palette.isOpen || this.quickAdd.isOpen || this.newNote.isOpen || this.glassMenu.isOpen || this.iconPicker.isOpen) return;
        if (event.isComposing) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
        // A focused button or list in the rail takes Enter and Space itself.
        if ((event.key === 'Enter' || event.key === ' ') && target?.closest('button, [role="button"]')) return;
        // A modal or a native menu is up and owns the keys.
        if (document.body.querySelector('.modal-container, .menu')) return;

        const mod = event.metaKey || event.ctrlKey;
        const key = event.key;
        const lower = key.length === 1 ? key.toLowerCase() : key;
        const consume = () => {
            event.preventDefault();
            event.stopPropagation();
            this.lastInput = 'keyboard';
        };

        if (this.menuEl) {
            if (key === 'Escape') {
                consume();
                this.closeMenu();
            }
            return;
        }

        // G then a letter: go to a list, Todoist style.
        if (this.pendingG && Date.now() - this.pendingG < 1200 && !mod) {
            this.pendingG = 0;
            const lists: Record<string, SmartListId> = { t: 'today', u: 'upcoming', a: 'anytime', i: 'in-progress', q: 'questions', d: 'logbook' };
            const id = lists[lower];
            if (id) {
                consume();
                this.setList({ kind: 'smart', id });
            } else if (lower === 'n' && this.inSidebar()) {
                consume();
                this.setList(this.thisNote());
            }
            return;
        }

        if (mod && lower === 'k' && !event.shiftKey && !event.altKey) {
            if (event.defaultPrevented) return;
            consume();
            this.togglePalette();
            return;
        }

        if (mod && lower === 'a' && !event.shiftKey) {
            consume();
            for (const task of this.order) this.selected.add(taskKey(task));
            this.paintSelection();
            return;
        }

        if (mod && lower === 'z' && !event.altKey) {
            consume();
            void this.undo();
            return;
        }

        if (mod && key === 'Backspace') {
            if (!this.hasTargets()) return;
            consume();
            this.deleteTasks(this.targets());
            return;
        }

        if (mod && key === 'Enter') {
            const task = this.findTask(this.highlightKey);
            if (task) {
                consume();
                void this.openTask(task, true);
            }
            return;
        }

        // Things' date nudges: ctrl ] and [ move the date a day, with shift a week.
        if (event.ctrlKey && !event.metaKey && (event.code === 'BracketRight' || event.code === 'BracketLeft')) {
            const tasks = this.targets();
            if (tasks.length === 0) return;
            consume();
            const days = (event.code === 'BracketRight' ? 1 : -1) * (event.shiftKey ? 7 : 1);
            void this.nudgeDates(tasks, days);
            return;
        }

        if (mod) return;

        switch (true) {
            case key === 'ArrowDown' || (lower === 'j' && !event.shiftKey):
                consume();
                this.moveHighlight(1, event.shiftKey);
                return;
            case key === 'ArrowUp' || (lower === 'k' && !event.shiftKey):
                consume();
                this.moveHighlight(-1, event.shiftKey);
                return;
            case key === 'J':
                consume();
                this.moveHighlight(1, true);
                return;
            case key === 'K':
                consume();
                this.moveHighlight(-1, true);
                return;
            case key === 'Delete':
                if (!this.hasTargets()) return;
                consume();
                this.deleteTasks(this.targets());
                return;
            case key === 'Escape':
                if (this.narrow && !this.railHidden) {
                    consume();
                    this.toggleRail();
                } else if (this.expandedKey) {
                    consume();
                    this.setExpanded(null);
                    this.paintSelection();
                } else if (this.selected.size > 0) {
                    consume();
                    this.selected.clear();
                    this.paintSelection();
                } else if (!this.inSidebar()) {
                    // In a tab of its own, Escape stays here. Passed on, Obsidian
                    // jumps to the last note and the next shortcut types into it.
                    consume();
                }
                return;
            case key === ' ':
                consume();
                this.toggleExpanded();
                return;
            case key === 'Enter': {
                const task = this.findTask(this.highlightKey);
                if (task) {
                    consume();
                    void this.openTask(task);
                }
                return;
            }
            case lower === 'x': {
                const highlighted = this.highlightKey;
                if (!highlighted) return;
                consume();
                if (this.selected.has(highlighted)) this.selected.delete(highlighted);
                else this.selected.add(highlighted);
                this.anchorKey = highlighted;
                this.paintSelection();
                return;
            }
            case event.code === 'KeyE' && event.altKey:
                if (!this.hasTargets()) return;
                consume();
                void this.setStatus(this.targets(), 'cancelled');
                return;
            case lower === 'e':
                if (!this.hasTargets()) return;
                consume();
                void this.toggleComplete(this.targets());
                return;
            case key === 'T':
                if (!this.hasTargets()) return;
                consume();
                void this.setDates(this.targets(), null);
                return;
            case lower === 't':
                if (!this.hasTargets()) return;
                consume();
                this.openPalette(this.dateStage(this.targets()));
                return;
            case key === '1' || key === '2' || key === '3':
                if (!this.hasTargets()) return;
                consume();
                void this.setPriority(this.targets(), Number(key) as 1 | 2 | 3);
                return;
            case key === '0':
                if (!this.hasTargets()) return;
                consume();
                void this.setPriority(this.targets(), null);
                return;
            case lower === 's':
                if (!this.hasTargets()) return;
                consume();
                this.openPalette(this.statusStage(this.targets()));
                return;
            case lower === 'm':
                if (!this.hasTargets()) return;
                consume();
                this.openMoveStage(this.targets());
                return;
            case lower === 'r' || key === 'F2': {
                const task = this.findTask(this.highlightKey);
                if (!task) return;
                consume();
                this.startRename(task);
                return;
            }
            case lower === 'a': {
                const task = this.findTask(this.highlightKey);
                if (!task) return;
                consume();
                this.addSubtask(task);
                return;
            }
            case lower === 'q' || lower === 'n':
                consume();
                this.openQuickAdd();
                return;
            case key === '/':
                consume();
                this.openPalette();
                return;
            case key === '?':
                consume();
                this.openPalette(this.shortcutsStage());
                return;
            case key === 'V':
                consume();
                this.openDisplayMenu(this.topbar.querySelector<HTMLElement>('.sh-display-button') ?? this.topbar);
                return;
            case lower === 'g' && !event.shiftKey:
                consume();
                this.pendingG = Date.now();
                return;
            case key === '[' && !event.ctrlKey:
                consume();
                this.toggleRail();
                return;
        }
    }

    // ── Writing ─────────────────────────────────────────────────────────

    private async write(tasks: Task[], label: string, transform: (line: string, task: Task) => string | null, linger = false): Promise<void> {
        if (tasks.length === 0) return;
        const started = performance.now();
        const result = await this.writer.apply(tasks, transform);
        if (result.missed.length > 0) {
            new Notice(t('tasksTab.notices.missed', { count: result.missed.length }));
        }
        if (result.changes.length === 0) {
            await this.refreshFiles(tasks.map(task => task.filePath));
            this.update(true);
            return;
        }

        const keys = result.changes.map(change => `${change.path}:${change.line}`);
        for (const key of keys) {
            if (!this.previewed.has(key)) this.justChanged.add(key);
        }
        this.previewed.clear();

        if (linger) this.linger(keys, started);

        await this.refreshFiles(result.changes.map(change => change.path));
        this.update(true);
        this.pushUndo(label, result.changes);
    }

    /**
     * Deletes tasks from their notes, each with the notes and subtasks
     * indented under it. The rows fold away first, and Undo puts the lines
     * back where they were.
     */
    private deleteTasks(tasks: Task[]): void {
        if (tasks.length === 0) return;
        const label = this.countLabel('deleted', tasks);
        const rows = tasks
            .map(task => this.column.querySelector<HTMLElement>(`.sh-task-row[data-key="${CSS.escape(taskKey(task))}"]`))
            .filter((row): row is HTMLElement => row !== null);
        collapse(rows, () => void this.removeAndRecord(tasks, label));
    }

    private async removeAndRecord(tasks: Task[], label: string): Promise<void> {
        const { removed, missed } = await this.writer.removeTasks(tasks);
        if (missed.length > 0) new Notice(t('tasksTab.notices.missed', { count: missed.length }));
        const paths = [...removed.map(block => block.path), ...missed.map(task => task.filePath)];
        for (const task of tasks) this.selected.delete(taskKey(task));
        if (tasks.some(task => taskKey(task) === this.expandedKey)) this.expandedKey = null;
        await this.refreshFiles(paths);
        this.render(true);
        if (removed.length === 0) return;
        this.undoStack.push({
            label,
            undo: async () => {
                await this.writer.restoreBlocks(removed);
                await this.refreshFiles(removed.map(block => block.path));
                this.render(true);
            }
        });
        this.toast(label, true);
    }

    /**
     * A completed row fades out while the rows below glide up into its
     * place. With Show completed on it stays in the list, and moves to the
     * bottom of its heading when completed tasks go last.
     */
    private releaseLingering(keys: string[]): void {
        for (const key of keys) this.lingering.delete(key);
        this.passHighlightOn(keys);
        const staying = new Set(tasksForList(this.allTasks, this.list, isoToday(), this.display(), this.lingering, this.todaysDailyNote()).map(taskKey));
        const leavingKeys = keys.filter(key => !staying.has(key));
        if (leavingKeys.length === 0) {
            this.update(true, true);
            return;
        }
        if (!this.removeRowsInPlace(leavingKeys)) this.render(true, true);
    }

    /**
     * Holds just-ticked rows in place, then settles them a moment after the
     * last tick. Each tick restarts the wait, so the row under the pointer
     * never moves while you're working down the list. The wait counts from
     * the tick, not from when the note finished saving.
     */
    private linger(keys: string[], since: number): void {
        for (const key of keys) this.lingering.add(key);
        this.settling.push(...keys);
        if (this.settleTimer !== null) window.clearTimeout(this.settleTimer);
        this.settleTimer = window.setTimeout(() => {
            this.settleTimer = null;
            const settled = this.settling;
            this.settling = [];
            this.releaseLingering(settled);
        }, Math.max(0, LINGER_MS - (performance.now() - since)));
    }

    private cancelSettling(): void {
        if (this.settleTimer !== null) window.clearTimeout(this.settleTimer);
        this.settleTimer = null;
        for (const key of this.settling) this.lingering.delete(key);
        this.settling = [];
    }

    /**
     * Completing the highlighted task from the keyboard hands the highlight
     * to the next open task, or the one before it at the end, so J and E keep
     * working down the list.
     */
    private passHighlightOn(keys: string[]): void {
        const key = this.highlightKey;
        if (this.lastInput !== 'keyboard' || !key || !keys.includes(key)) return;
        const task = this.findTask(key);
        const index = this.orderIndex.get(key);
        if (!task || isOpenTask(task) || index === undefined) return;
        const open = (candidate: Task) => {
            const fresh = this.findTask(taskKey(candidate));
            return fresh !== undefined && isOpenTask(fresh) && !keys.includes(taskKey(candidate));
        };
        const after = this.order.slice(index + 1).find(open);
        const before = after ? undefined : this.order.slice(0, index).reverse().find(open);
        const next = after ?? before;
        this.highlightKey = next ? taskKey(next) : null;
        this.anchorKey = this.highlightKey;
        this.paintSelection();
    }

    /**
     * Takes rows out of the list without rebuilding it, when every group they
     * leave is still there afterwards: the rows go, the counts update, and
     * the rows below glide up into the gap while the ones that went fade out.
     */
    private removeRowsInPlace(keys: string[]): boolean {
        if (!this.column || this.planPending || !this.contentEl.isShown()) return false;
        const today = isoToday();
        const display = this.display();
        const tasks = tasksForList(this.allTasks, this.list, today, display, this.lingering, this.todaysDailyNote());
        const groups = buildGroups(tasks, this.list, today, display, this.groupLabels(), this.noteInfo, dateLocale(), this.lingering, this.todaysDailyNote());
        const shape = (signature: string) => signature.split('|').map(part => part.replace(/:\d+:/, ':')).join('|');
        const nextSignature = this.groupSignatureOf(groups);
        if (shape(nextSignature) !== shape(this.groupSignature) || groups.some(group => group.count === 0)) return false;

        const before = motionAllowed() ? capture(this.column, this.scroller) : null;
        const ids = new Set(keys.map(key => `task:${key}`));
        const leaving = before ? new Map([...snapshot(this.column, this.scroller, '[data-flip^="task:"]')].filter(([id]) => ids.has(id))) : undefined;
        const gone = new Set(keys);
        for (const key of keys) {
            this.rowEls.get(key)?.remove();
            this.rowEls.delete(key);
            this.rowTasks.delete(key);
            this.rowGroups.delete(key);
            this.rowSigs.delete(key);
            this.selected.delete(key);
            if (this.highlightKey === key) this.highlightKey = null;
        }
        this.order = this.order.filter(task => !gone.has(taskKey(task)));
        this.orderIndex = new Map(this.order.map((task, i) => [taskKey(task), i]));
        for (const group of groups) {
            const count = this.column.querySelector(`[data-flip="group:${CSS.escape(group.key)}"] .sh-group-count`);
            if (count) count.setText(String(group.count));
        }
        this.groupSignature = nextSignature;
        if (before) flip(this.column, this.scroller, before, { move: 200, leaving });
        this.renderRail(today);
        this.paintSelection();
        return true;
    }

    private pushUndo(label: string, changes: LineChange[]): void {
        this.undoStack.push({
            label,
            undo: async () => {
                await this.writer.undo(changes);
                for (const change of changes) this.justChanged.add(`${change.path}:${change.line}`);
                await this.refreshFiles(changes.map(change => change.path));
                this.update(true);
            }
        });
        if (this.undoStack.length > 50) this.undoStack.shift();
        this.toast(label, true);
    }

    private async undo(): Promise<void> {
        const entry = this.undoStack.pop();
        if (!entry) {
            this.toast(t('tasksTab.notices.nothingToUndo'), false);
            return;
        }
        await entry.undo();
        this.toast(t('tasksTab.notices.undone', { label: entry.label }), false);
    }

    private countLabel(key: string, tasks: Task[]): string {
        if (tasks.length === 1) return t(`tasksTab.notices.${key}One`, { task: truncate(this.plainText(tasks[0]), 40) });
        return t(`tasksTab.notices.${key}Many`, { count: tasks.length });
    }

    private plainText(task: Task): string {
        return editableTitle(task.text, task.dateText).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s{2,}/g, ' ').trim();
    }

    private async toggleComplete(tasks: Task[]): Promise<void> {
        const allDone = tasks.every(task => statusOf(task) === 'done');
        const state = allDone ? ' ' : 'x';
        // The tick shows at once; the note is written right behind it.
        this.previewStatus(tasks, allDone ? 'todo' : 'done');
        await this.write(tasks, this.countLabel(allDone ? 'reopened' : 'completed', tasks), line => withState(line, state), !allDone);
    }

    /** Repaints just these rows' checkboxes ahead of the write, with the pop. */
    private previewStatus(tasks: Task[], status: TaskStatus): void {
        for (const task of tasks) {
            const key = taskKey(task);
            const row = this.rowEls.get(key);
            const glyph = row?.querySelector<HTMLElement>('.sh-task-glyph');
            if (!row || !glyph) continue;
            glyph.empty();
            delete glyph.dataset.priority;
            delete glyph.dataset.marker;
            delete glyph.dataset.tone;
            paintGlyph(glyph, { status, priority: undefined });
            glyph.removeClass('is-just-changed');
            void glyph.offsetWidth;
            glyph.addClass('is-just-changed');
            row.toggleClass('is-resolved', status === 'done' || status === 'cancelled');
            row.dataset.status = status;
            this.previewed.add(key);
        }
    }

    private async setStatus(tasks: Task[], status: TaskStatus): Promise<void> {
        const state = statusToCheckboxState(status);
        const resolves = status === 'done' || status === 'cancelled';
        await this.write(tasks, this.countLabel(status === 'cancelled' ? 'cancelled' : 'statusSet', tasks), line => withState(line, state), resolves);
    }

    /** Sets an alternate checkbox such as [>] or [*]. Like a status, it replaces any priority. */
    private async setMarker(tasks: Task[], char: string): Promise<void> {
        await this.write(tasks, this.countLabel('statusSet', tasks), line => withState(line, char));
    }

    private async setPriority(tasks: Task[], level: 1 | 2 | 3 | null): Promise<void> {
        await this.write(tasks, this.countLabel('prioritySet', tasks), (line) => {
            const parsed = parseTaskLine(line);
            if (!parsed) return null;
            // Status and priority share the brackets, so a priority replaces a status.
            if (level) return withState(line, `!${level}`);
            return parsed.state.startsWith('!') ? withState(line, ' ') : line;
        });
    }

    /** Sets a day, and a time with it when one is given. A time left out stays as each task has it. */
    private async setDates(tasks: Task[], iso: string | null, time?: string | null): Promise<void> {
        const formatted = iso ? this.formatDate(iso) : null;
        const timeText = time ? this.formatTime(time) : time;
        const key = !iso ? 'dateRemoved' : tasks.every(task => !task.date) ? 'dateAdded' : 'dateSet';
        await this.write(tasks, this.countLabel(key, tasks), (line, task) => {
            const parsed = parseTaskLine(line);
            if (!parsed) return null;
            return formatTaskLine({ ...parsed, text: setDueInText(parsed.text, task, formatted, timeText) });
        });
    }

    /**
     * Sets or removes a time and keeps each task's own day, so a time on its
     * own never moves a task. A task with no day gets today.
     */
    private async setTimes(tasks: Task[], time: string | null): Promise<void> {
        const today = isoToday();
        const timeText = time ? this.formatTime(time) : null;
        // Removing only touches, and only counts, the tasks that had a time.
        const targets = time ? tasks : tasks.filter(task => task.time);
        if (targets.length === 0) return;
        await this.write(targets, this.countLabel(time ? 'timeSet' : 'timeRemoved', targets), (line, task) => {
            const parsed = parseTaskLine(line);
            if (!parsed) return null;
            return formatTaskLine({ ...parsed, text: setDueInText(parsed.text, task, this.formatDate(task.date ?? today), timeText) });
        });
    }

    private async nudgeDates(tasks: Task[], days: number): Promise<void> {
        const today = isoToday();
        await this.write(tasks, this.countLabel('dateSet', tasks), (line, task) => {
            const parsed = parseTaskLine(line);
            if (!parsed) return null;
            const next = this.formatDate(addDays(task.date ?? today, days));
            return formatTaskLine({ ...parsed, text: setDueInText(parsed.text, task, next) });
        });
    }

    private async copyTasks(tasks: Task[]): Promise<void> {
        const lines = tasks.map(task => {
            const state = task.priority ? `!${task.priority}` : task.marker ?? statusToCheckboxState(statusOf(task));
            // A copied ID would give the pasted task the same event and to-do as this one.
            return `- [${state}] ${stripThingsId(stripCalendarRef(task.text))}`;
        });
        await navigator.clipboard.writeText(lines.join('\n'));
        this.toast(this.countLabel('copied', tasks), false);
    }

    /** Adds tasks to a note, with `notes` written under the first one. */
    private async addLines(lines: string[], destination: Destination, notes?: string): Promise<boolean> {
        const parent = destination.parent;
        let at: number;
        let written = lines;
        // The first task's line: past the new heading, when one was added.
        let first: number | null = null;
        if (parent) {
            const placed = await this.writer.insertUnder(destination.path, parent, lines, notes);
            if (!placed) {
                new Notice(t('tasksTab.notices.parentMissing'));
                return false;
            }
            ({ at, lines: written } = placed);
        } else if (destination.create && destination.heading) {
            const placed = await this.writer.insertUnderNewHeading(destination.path, destination.heading, destination.create.level, destination.create.where, lines, notes);
            if (!placed) {
                new Notice(t('tasksTab.notices.noteMissing'));
                return false;
            }
            // The heading exists now, so the next task simply goes under it.
            ({ at, added: written } = placed);
            first = placed.first;
            this.writeJson(STORAGE.destination, { path: destination.path, heading: destination.heading });
        } else {
            const placed = await this.writer.insert(destination.path, destination.heading, lines, destination.headingLine, notes);
            if (!placed) {
                new Notice(t('tasksTab.notices.noteMissing'));
                return false;
            }
            ({ at, lines: written } = placed);
            // A subtask's place isn't remembered: the next task goes back to a note.
            this.writeJson(STORAGE.destination, destination);
        }
        await this.refreshFile(destination.path);
        // Line numbers are the tasks' identity, so whatever refers to a task
        // below the new lines follows it down.
        const follow = (key: string) => {
            if (!key.startsWith(`${destination.path}:`)) return key;
            const line = Number(key.slice(destination.path.length + 1));
            return line >= at ? `${destination.path}:${line + written.length}` : key;
        };
        this.selected = new Set([...this.selected].map(follow));
        if (this.highlightKey) this.highlightKey = follow(this.highlightKey);
        if (this.expandedKey) this.expandedKey = follow(this.expandedKey);
        const keys = lines.map((_line, i) => `${destination.path}:${(first ?? at) + i}`);
        this.render(true);
        const shown = this.revealAdded(keys);

        const label = parent
            ? lines.length === 1
                ? t('tasksTab.notices.addedUnderOne', { task: truncate(parent.title, 40) })
                : t('tasksTab.notices.addedUnderMany', { count: lines.length, task: truncate(parent.title, 40) })
            : lines.length === 1
                ? t('tasksTab.notices.addedOne', { note: this.destinationLabel(destination) })
                : t('tasksTab.notices.addedMany', { count: lines.length, note: this.destinationLabel(destination) });
        this.undoStack.push({
            label,
            undo: async () => {
                await this.writer.remove(destination.path, at, written);
                await this.refreshFile(destination.path);
                this.render(true);
            }
        });
        // A task that lands outside this list gets a way to go and see it.
        this.toast(label, true, shown ? undefined : {
            label: t('tasksTab.actions.show'),
            run: () => {
                this.pendingReveal = { keys, scroll: true };
                this.setList({ kind: 'note', path: destination.path });
                this.revealAdded(keys, true);
            }
        });
        return true;
    }

    /**
     * Makes newly added tasks easy to spot: they arrive with a small drop and
     * settle. With `scroll`, the list also brings them to its middle, for
     * when you asked to go and see them. Returns false when none of them is
     * in this list.
     */
    private revealAdded(keys: string[], scroll = false): boolean {
        // Whether the tasks belong to this list is a question for the data;
        // their rows may simply not be drawn yet.
        const inList = new Set(tasksForList(this.allTasks, this.list, isoToday(), this.display(), this.lingering, this.todaysDailyNote()).map(taskKey));
        const present = keys.filter(key => inList.has(key));
        if (present.length === 0) {
            this.pendingReveal = null;
            return false;
        }
        const rows = present.map(key => this.rowEls.get(key)).filter((row): row is HTMLElement => row !== undefined);
        if (rows.length === 0) {
            // Still being drawn in slices: finish() calls back once it's done.
            this.pendingReveal = this.planPending ? { keys: present, scroll } : null;
            return true;
        }
        this.pendingReveal = null;

        if (scroll) {
            const first = rows[0];
            const target = first.offsetTop - this.scroller.clientHeight / 2 + first.offsetHeight / 2;
            const top = Math.max(0, Math.min(target, this.scroller.scrollHeight - this.scroller.clientHeight));
            if (Math.abs(top - this.scroller.scrollTop) > 4) {
                this.scroller.scrollTo({ top, behavior: motionAllowed() ? 'smooth' : 'auto' });
            }
        }

        rows.forEach((row, i) => {
            // The list's own fade-in for new rows would fight this one.
            for (const animation of row.getAnimations()) {
                if (!('animationName' in animation)) animation.cancel();
            }
            row.removeClass('is-new');
            void row.offsetWidth;
            row.setCssProps({ '--sh-new-delay': `${Math.min(i, 8) * 70}ms` });
            row.addClass('is-new');
            const done = (event: AnimationEvent) => {
                if (event.target !== row || event.animationName !== 'sh-row-arrive') return;
                row.removeClass('is-new');
                row.removeEventListener('animationend', done);
            };
            row.addEventListener('animationend', done);
        });
        return true;
    }

    // ── Opening notes ───────────────────────────────────────────────────

    private openPath(path: string, line?: number, split = false): Promise<void> {
        return openNoteAt(this.app, path, line, split);
    }

    private async openTask(task: Task, split = false): Promise<void> {
        await this.openPath(task.filePath, task.lineNumber, split);
    }

    // ── Quick add destinations ──────────────────────────────────────────

    private destinationLabel(destination: Destination): string {
        const name = this.noteInfo.basename(destination.path);
        return destination.heading ? `${name} › ${destination.heading}` : name;
    }

    /**
     * Where a new task goes: the note on screen, else the last place a task
     * went, else today's daily note, a note called Inbox, or the note opened last.
     */
    private defaultDestination(): Destination | null {
        if (this.list.kind === 'note' && this.list.path) return { path: this.list.path };
        const exists = (path: string) => this.app.vault.getAbstractFileByPath(path) instanceof TFile;
        const remembered = this.readJson<Destination | null>(STORAGE.destination, null);
        if (remembered && exists(remembered.path)) return remembered;
        const daily = this.todaysDailyNote();
        if (daily) return { path: daily };
        const inbox = this.app.metadataCache.getFirstLinkpathDest('Inbox', '');
        if (inbox?.extension === 'md') return { path: inbox.path };
        const recent = this.app.workspace.getLastOpenFiles().find(path => path.endsWith('.md') && exists(path));
        return recent ? { path: recent } : null;
    }

    /** Notes with tasks first, each followed by its headings, then every other note. */
    /**
     * Every note a task can go to, the likely ones first: the current
     * default, today's daily note, the notes opened lately, then notes with
     * tasks, most recently edited first. Notes with tasks list their headings,
     * leaving out a top heading that only repeats the note's name.
     */
    private destinationChoices(): Destination[] {
        const withTasks = new Set(this.allTasks.map(task => task.filePath));
        const recent = this.app.workspace.getLastOpenFiles();
        const first = [this.defaultDestination()?.path, this.todaysDailyNote()];
        const rankOf = (file: TFile) => {
            const pinned = first.indexOf(file.path);
            if (pinned !== -1) return pinned;
            const opened = recent.indexOf(file.path);
            if (opened !== -1) return 2 + opened / recent.length;
            return withTasks.has(file.path) ? 3 : 4;
        };
        const files = this.app.vault.getMarkdownFiles()
            .filter(file => withTasks.has(file.path) || this.taskManager.shouldProcessFile(file))
            .map(file => ({ file, rank: rankOf(file) }))
            .sort((a, b) => a.rank - b.rank || b.file.stat.mtime - a.file.stat.mtime);
        const choices: Destination[] = [];
        for (const { file, rank } of files) {
            choices.push({ path: file.path });
            if (rank === 4) continue;
            const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
            for (const heading of headings) {
                if (heading.level === 1 && heading.heading.trim().toLowerCase() === file.basename.toLowerCase()) continue;
                choices.push({ path: file.path, heading: heading.heading, headingLine: heading.position.start.line });
            }
        }
        return choices;
    }

    /**
     * The note picker for quick add: a palette page over the hidden panel.
     * Typing a name the note on the chip has no heading for offers to
     * create it there, at the top of the note or the bottom, the one picked
     * last time first.
     */
    private pickDestination(done: (destination: Destination) => void, current?: Destination): void {
        this.quickAdd.setHidden(true);
        const choices = this.destinationChoices();
        this.palette.open({
            placeholder: '',
            sections: [],
            items: () => [],
            onClose: () => this.quickAdd.setHidden(false)
        }, {
            title: t('tasksTab.quickAdd.addTo'),
            placeholder: t('tasksTab.quickAdd.destinationPlaceholder'),
            items: () => choices.map(choice => {
                const name = this.noteInfo.basename(choice.path);
                return {
                    id: `dest:${choice.path}#${choice.heading ?? ''}#${choice.headingLine ?? ''}`,
                    section: '',
                    icon: choice.heading ? 'heading' : this.noteIcon(choice.path) ?? 'file-text',
                    label: choice.heading ?? name,
                    sublabel: choice.heading ? name : this.noteInfo.folder(choice.path) || undefined,
                    keywords: `${name} ${choice.heading ?? ''}`,
                    run: () => done(choice)
                };
            }),
            footer: (query) => [...this.newHeadingRows(query, current, choices, done), ...this.newNoteRows(query, done)]
        });
    }

    /** The picker's rows for a heading named in the query, in the note on the chip. */
    private newHeadingRows(query: string, current: Destination | undefined, choices: readonly Destination[], done: (destination: Destination) => void): PaletteItem[] {
        const name = query.trim();
        if (!name || !current || !(this.app.vault.getAbstractFileByPath(current.path) instanceof TFile)) return [];
        const path = current.path;
        const note = this.noteInfo.basename(path);
        const headings = this.headingsOf(path);
        // The note has that heading already: offer it, when the list above doesn't.
        const existing = headings.find(heading => heading.title.toLowerCase() === name.toLowerCase());
        if (existing) {
            if (choices.some(choice => choice.path === path && choice.headingLine === existing.line)) return [];
            return [{
                id: `dest:${path}#${existing.title}#${existing.line}`,
                section: '',
                icon: 'heading',
                label: existing.title,
                sublabel: note,
                run: () => done({ path, heading: existing.title, headingLine: existing.line })
            }];
        }
        const level = newHeadingLevel(headings, current.heading);
        const last = this.readJson<'top' | 'bottom'>(STORAGE.newHeading, 'bottom');
        const order: Array<'top' | 'bottom'> = last === 'top' ? ['top', 'bottom'] : ['bottom', 'top'];
        return order.map(where => ({
            id: `new-heading:${where}`,
            section: '',
            icon: where === 'top' ? 'arrow-up-to-line' : 'arrow-down-to-line',
            label: t(where === 'top' ? 'tasksTab.quickAdd.createHeadingTop' : 'tasksTab.quickAdd.createHeadingBottom', { heading: name, note }),
            run: () => {
                this.writeJson(STORAGE.newHeading, where);
                done({ path, heading: name, create: { level, where } });
            }
        }));
    }

    // ── Palette ─────────────────────────────────────────────────────────

    private openPalette(stage?: PaletteStage): void {
        this.syncDateOrder();
        this.closeMenu();
        const sections = {
            selection: t('tasksTab.palette.selection'),
            lists: t('tasksTab.palette.lists'),
            actions: t('tasksTab.palette.actions'),
            notes: t('tasksTab.palette.notes'),
            tasks: t('tasksTab.palette.tasks')
        };
        this.palette.open({
            placeholder: t('tasksTab.palette.placeholder'),
            sections: [sections.selection, sections.lists, sections.actions, sections.notes, sections.tasks],
            items: (query) => this.paletteItems(query, sections),
            onClose: () => this.focusList()
        }, stage);
    }

    private paletteItems(query: string, sections: Record<'selection' | 'lists' | 'actions' | 'notes' | 'tasks', string>): PaletteItem[] {
        const items: PaletteItem[] = [];
        const targets = this.targets();

        if (targets.length > 0) {
            const allDone = targets.every(task => statusOf(task) === 'done');
            const scope = targets.length > 1 ? ` (${targets.length})` : '';
            items.push(
                { id: 'complete', section: sections.selection, icon: allDone ? 'rotate-ccw' : 'check', label: (allDone ? t('tasksTab.actions.reopen') : t('tasksTab.actions.complete')) + scope, detail: shortcut('E'), run: () => void this.toggleComplete(targets) },
                { id: 'date', section: sections.selection, icon: 'calendar', label: t('tasksTab.actions.setDate') + scope, detail: shortcut('T'), stage: this.dateStage(targets), keywords: 'schedule reschedule due when' },
                { id: 'priority', section: sections.selection, icon: 'flag', label: t('tasksTab.actions.setPriority') + scope, detail: shortcut('1–3'), stage: this.priorityStage(targets) },
                { id: 'status', section: sections.selection, icon: 'circle-dot', label: t('tasksTab.actions.setStatus') + scope, detail: shortcut('S'), stage: this.statusStage(targets), keywords: 'in progress question cancel' },
                { id: 'cancel', section: sections.selection, icon: 'circle-slash', label: t('tasksTab.actions.cancel') + scope, detail: shortcut('⌥E'), run: () => void this.setStatus(targets, 'cancelled') },
                { id: 'copy', section: sections.selection, icon: 'copy', label: t('tasksTab.actions.copy') + scope, run: () => void this.copyTasks(targets), keywords: 'markdown clipboard' },
                { id: 'delete', section: sections.selection, icon: 'trash-2', label: t('tasksTab.actions.delete') + scope, detail: shortcut('⌘⌫'), destructive: true, keywords: 'remove', run: () => this.deleteTasks(targets) }
            );
            if (targets.some(task => task.date)) {
                items.push({ id: 'remove-date', section: sections.selection, icon: 'calendar-x', label: t('tasksTab.actions.removeDate') + scope, detail: shortcut('⇧T'), run: () => void this.setDates(targets, null) });
            }
            const moveStage = this.moveStage(targets);
            {
                items.push({ id: 'move', section: sections.selection, icon: 'folder-input', label: t('tasksTab.actions.move') + scope, detail: shortcut('M'), stage: moveStage, keywords: 'note section header heading reorder new' });
            }
            if (targets.length === 1) {
                const task = targets[0];
                items.push(
                    { id: 'open', section: sections.selection, icon: 'arrow-up-right', label: t('tasksTab.actions.openInNote'), detail: shortcut('↵'), run: () => void this.openTask(task) },
                    { id: 'open-split', section: sections.selection, icon: 'columns-2', label: t('tasksTab.actions.openToSide'), detail: shortcut('⌘↵'), run: () => void this.openTask(task, true) }
                );
            }
        }

        const counts = listCounts(this.allTasks, isoToday(), this.todaysDailyNote());
        const hints: Record<SmartListId, string> = { today: 'G T', upcoming: 'G U', anytime: 'G A', 'in-progress': 'G I', questions: 'G Q', logbook: 'G D' };
        const countOf: Partial<Record<SmartListId, number>> = { today: counts.today, upcoming: counts.upcoming, anytime: counts.anytime, 'in-progress': counts.inProgress, questions: counts.questions };
        if (this.inSidebar()) items.push({
            id: 'list:this-note',
            section: sections.lists,
            icon: 'file-text',
            label: t('tasksTab.lists.thisNote'),
            detail: shortcut('G N'),
            keywords: 'current open active',
            run: () => this.setList(this.thisNote())
        });
        for (const id of SMART_LISTS) {
            items.push({
                id: `list:${id}`,
                section: sections.lists,
                paintIcon: (el) => paintListIcon(el, id),
                label: t(`tasksTab.lists.${id}`),
                sublabel: countOf[id] ? String(countOf[id]) : undefined,
                detail: shortcut(hints[id]),
                run: () => this.setList({ kind: 'smart', id })
            });
        }

        items.push(
            { id: 'add', section: sections.actions, icon: 'plus', label: t('tasksTab.actions.addTask'), detail: shortcut('Q'), keywords: 'new create quick capture', run: () => this.openQuickAdd() },
            { id: 'display', section: sections.actions, icon: 'sliders-horizontal', label: t('tasksTab.actions.display'), detail: shortcut('⇧V'), keywords: 'group sort view options', run: () => this.openDisplayMenu(this.topbar.querySelector<HTMLElement>('.sh-display-button') ?? this.topbar) },
            { id: 'new-note', section: sections.actions, icon: 'file-plus', label: t('tasksTab.actions.newNote'), keywords: 'create file page project list', run: () => this.openNewNote() },
            { id: 'rail', section: sections.actions, icon: 'panel-left', label: t('tasksTab.actions.toggleSidebar'), detail: shortcut('['), run: () => this.toggleRail() }
        );
        if (this.list.kind === 'note' && this.list.path) {
            const path = this.list.path;
            const pinned = this.plugin.settings.pinnedNotes.includes(path);
            items.push({ id: 'pin', section: sections.actions, icon: pinned ? 'pin-off' : 'pin', label: t(pinned ? 'tasksTab.actions.unpinNote' : 'tasksTab.actions.pinNote'), keywords: 'pinned sidebar favorite star', run: () => void this.togglePinned(path) });
            items.push({ id: 'icon', section: sections.actions, icon: this.noteIcon(path) ?? 'smile-plus', label: t('tasksTab.actions.chooseIconNote'), keywords: 'icon emoji symbol picture', run: () => this.chooseNoteIcon(path) });
            if (this.canAddHeading()) {
                items.push({ id: 'new-heading', section: sections.actions, icon: 'heading', label: t('tasksTab.actions.newHeading'), detail: shortcut('⌘⇧N'), keywords: 'add create section group title', run: () => this.startNewHeading() });
            }
        }
        // A list of keyboard shortcuts is no use without a keyboard.
        if (!Platform.isMobile) {
            items.push({ id: 'shortcuts', section: sections.actions, icon: 'keyboard', label: t('tasksTab.actions.shortcuts'), detail: '?', stage: this.shortcutsStage() });
        }
        if (this.undoStack.length > 0) {
            const last = this.undoStack[this.undoStack.length - 1];
            items.push({ id: 'undo', section: sections.actions, icon: 'undo-2', label: t('tasksTab.actions.undo'), sublabel: last.label, detail: shortcut('⌘Z'), run: () => void this.undo() });
        }

        if (query.trim() === '') return items;

        for (const area of railAreas(this.allTasks, this.noteInfo)) {
            for (const note of area.notes) {
                items.push({
                    id: `note:${note.path}`,
                    section: sections.notes,
                    icon: this.noteIcon(note.path) ?? 'file-text',
                    label: note.name,
                    sublabel: area.folder || undefined,
                    detail: String(note.open),
                    run: () => this.setList({ kind: 'note', path: note.path })
                });
            }
        }

        const taskItems = [...this.allTasks].sort((a, b) => Number(isOpenTask(b)) - Number(isOpenTask(a)));
        for (const task of taskItems) {
            items.push({
                id: `task:${taskKey(task)}`,
                section: sections.tasks,
                label: this.plainText(task),
                sublabel: breadcrumbFor(task, 'flat', this.noteInfo),
                paintIcon: (el) => paintGlyph(el.createDiv({ cls: 'sh-task-glyph is-small' }), task),
                run: () => this.revealTask(task)
            });
        }
        return items;
    }

    /** Shows a task found from the palette: in this list if it's here, otherwise in its note. */
    private revealTask(task: Task): void {
        const key = taskKey(task);
        if (!this.order.some(candidate => taskKey(candidate) === key)) {
            this.list = { kind: 'note', path: task.filePath };
            this.writeJson(STORAGE.list, this.list);
            if (!isOpenTask(task)) this.setDisplayQuiet({ showCompleted: true });
        }
        this.selected.clear();
        this.highlightKey = key;
        this.expandedKey = key;
        this.render();
        this.scrollToRow(key);
    }

    private setDisplayQuiet(patch: Partial<DisplayOptions>): void {
        this.displayByList[listKey(this.list)] = displayChanges({ ...this.display(), ...patch }, this.list);
        this.writeJson(STORAGE.display, this.displayByList);
    }

    private dateStage(tasks: Task[]): PaletteStage {
        const today = isoToday();
        const saturday = weekday(today) === 6 ? today : addDays(today, (6 - weekday(today) + 7) % 7);
        const presets: Array<[string, string]> = [
            [t('tasksTab.dates.today'), today],
            [t('tasksTab.dates.tomorrow'), addDays(today, 1)],
            [t('tasksTab.dates.weekend'), saturday],
            [t('tasksTab.dates.nextWeek'), addDays(startOfWeek(today), 7)],
            [t('tasksTab.dates.twoWeeks'), addDays(today, 14)]
        ];
        const scope = tasks.length > 1 ? ` · ${tasks.length}` : '';
        return {
            title: t('tasksTab.actions.setDate') + scope,
            placeholder: t('tasksTab.palette.datePlaceholder'),
            readsQuery: true,
            items: (query) => {
                const rows: PaletteItem[] = [];
                const read = parseDateTimeQuery(query, today);
                const parsed = read?.date;
                const time = read?.time;
                if (parsed) {
                    const label = `${this.dateLabel(parsed).text}${time ? ` ${this.timeLabel(time)}` : ''}`;
                    rows.push({ id: `date:${parsed}`, section: '', icon: 'calendar-check', label, sublabel: this.formatDate(parsed), run: () => void this.setDates(tasks, parsed, time) });
                } else if (time) {
                    rows.push({ id: `time:${time}`, section: '', icon: 'clock', label: t('tasksTab.dates.atTime', { time: this.timeLabel(time) }), sublabel: t('tasksTab.dates.keepsDay'), run: () => void this.setTimes(tasks, time) });
                }
                const needle = query.trim().toLowerCase();
                for (const [label, iso] of presets) {
                    if (iso === parsed) continue;
                    if (needle && !label.toLowerCase().includes(needle)) continue;
                    rows.push({ id: `date:${label}`, section: '', icon: 'calendar', label, sublabel: this.dateLabel(iso).text === label ? this.formatDate(iso) : this.dateLabel(iso).text, run: () => void this.setDates(tasks, iso) });
                }
                if (tasks.some(task => task.date) && (!needle || t('tasksTab.dates.noDate').toLowerCase().includes(needle))) {
                    rows.push({ id: 'date:none', section: '', icon: 'calendar-x', label: t('tasksTab.dates.noDate'), divider: true, run: () => void this.setDates(tasks, null) });
                }
                if (!needle) {
                    rows.push({ id: 'time:add', section: '', icon: 'clock', label: t('tasksTab.actions.addTime'), divider: !rows.some(row => row.divider), stage: this.timeStage(tasks) });
                    if (tasks.some(task => task.time)) {
                        rows.push({ id: 'time:none', section: '', icon: 'alarm-clock-off', label: t('tasksTab.actions.removeTime'), run: () => void this.setTimes(tasks, null) });
                    }
                }
                return rows;
            }
        };
    }

    /** A time for the tasks, typed or picked, on each task's own day. */
    private timeStage(tasks: Task[]): PaletteStage {
        const scope = tasks.length > 1 ? ` · ${tasks.length}` : '';
        return {
            title: t('tasksTab.actions.addTime') + scope,
            placeholder: t('tasksTab.palette.timePlaceholder'),
            readsQuery: true,
            items: (query) => {
                const rows: PaletteItem[] = [];
                const typed = parseTime(query);
                if (typed) rows.push({ id: `time:${typed}`, section: '', icon: 'clock', label: this.timeLabel(typed), run: () => void this.setTimes(tasks, typed) });
                for (const time of TIME_PRESETS) {
                    if (time === typed) continue;
                    rows.push({ id: `time:${time}`, section: '', icon: 'clock', label: this.timeLabel(time), run: () => void this.setTimes(tasks, time) });
                }
                return rows;
            }
        };
    }

    private priorityStage(tasks: Task[]): PaletteStage {
        return {
            title: t('tasksTab.actions.setPriority'),
            placeholder: t('tasksTab.palette.priorityPlaceholder'),
            items: () => {
                const levels: Array<1 | 2 | 3> = [1, 2, 3];
                const rows: PaletteItem[] = levels.map(level => ({
                    id: `p${level}`,
                    section: '',
                    label: t(`tasksTab.priority.p${level}`),
                    detail: shortcut(String(level)),
                    paintIcon: (el: HTMLElement) => {
                        const flag = el.createDiv({ cls: 'sh-flag' });
                        flag.dataset.priority = String(level);
                        setIcon(flag, 'flag');
                    },
                    run: () => void this.setPriority(tasks, level)
                }));
                rows.push({ id: 'p0', section: '', icon: 'flag-off', label: t('tasksTab.priority.none'), detail: shortcut('0'), run: () => void this.setPriority(tasks, null) });
                return rows;
            }
        };
    }

    private statusStage(tasks: Task[]): PaletteStage {
        const statuses: TaskStatus[] = ['todo', 'in-progress', 'question', 'done', 'cancelled'];
        return {
            title: t('tasksTab.actions.setStatus'),
            placeholder: t('tasksTab.palette.statusPlaceholder'),
            items: () => [
                ...statuses.map(status => ({
                    id: `status:${status}`,
                    section: '',
                    label: t(`tasksTab.status.${status}`),
                    paintIcon: (el: HTMLElement) => paintGlyph(el.createDiv({ cls: 'sh-task-glyph is-small' }), { status, priority: undefined }),
                    run: () => void this.setStatus(tasks, status)
                })),
                ...MARKER_DEFS.map((def, index) => ({
                    id: `marker:${def.id}`,
                    section: '',
                    label: t(`tasksTab.markers.${def.id}`),
                    detail: `[${def.char}]`,
                    divider: index === 0,
                    paintIcon: (el: HTMLElement) => paintGlyph(el.createDiv({ cls: 'sh-task-glyph is-small' }), { status: 'todo', priority: undefined, marker: def.char }),
                    run: () => void this.setMarker(tasks, def.char)
                }))
            ]
        };
    }

    /** The note's headings, as Obsidian has read them. */
    private headingsOf(path: string): NoteHeading[] {
        const file = this.app.vault.getAbstractFileByPath(path);
        const headings = file instanceof TFile ? this.app.metadataCache.getFileCache(file)?.headings ?? [] : [];
        return headings.map(heading => ({ line: heading.position.start.line, level: heading.level, title: heading.heading.trim() }));
    }

    /** The one note some tasks share, or null when they come from several. */
    private sharedNote(tasks: Task[]): string | null {
        const path = tasks[0]?.filePath;
        return path && tasks.every(task => task.filePath === path) ? path : null;
    }

    private openMoveStage(tasks: Task[]): void {
        this.openPalette(this.moveStage(tasks));
    }

    /**
     * A page of places to move tasks to: the headings of their own note
     * first, then every other note and its headings. Typing a name their
     * note has no heading for offers to create it, at the top of the note or
     * the bottom, the one picked last time first.
     */
    private moveStage(tasks: Task[]): PaletteStage {
        const path = this.sharedNote(tasks);
        const scope = tasks.length > 1 ? ` · ${tasks.length}` : '';
        const own = path ? this.ownHeadingRows(tasks, path) : [];
        const elsewhere: PaletteItem[] = this.destinationChoices()
            .filter(choice => choice.path !== path)
            .map(choice => {
                const name = this.noteInfo.basename(choice.path);
                const target: MoveTarget = choice.heading ? { kind: 'heading', heading: choice.heading, line: choice.headingLine } : { kind: 'loose' };
                return {
                    id: `move:${choice.path}#${choice.heading ?? ''}#${choice.headingLine ?? ''}`,
                    section: '',
                    icon: choice.heading ? 'heading' : this.noteIcon(choice.path) ?? 'file-text',
                    label: choice.heading ?? name,
                    sublabel: choice.heading ? name : this.noteInfo.folder(choice.path) || undefined,
                    run: () => void this.moveToNote(tasks, choice.path, target, this.destinationLabel(choice))
                };
            });
        return {
            title: t('tasksTab.palette.moveTo') + scope,
            placeholder: t(path ? 'tasksTab.palette.movePlaceholder' : 'tasksTab.quickAdd.destinationPlaceholder'),
            readsQuery: true,
            items: (query) => {
                const name = query.trim();
                if (!name) {
                    if (own.length > 0 && elsewhere.length > 0) return [...own, { ...elsewhere[0], divider: true }, ...elsewhere.slice(1)];
                    return [...own, ...elsewhere];
                }
                return rank(name, [...own, ...elsewhere], row => ({ primary: row.label, secondary: row.sublabel })).map(hit => hit.item);
            },
            footer: (query) => (path ? this.newHeadingMoveRows(tasks, path, query) : [])
        };
    }

    /** The move page's rows for the headings of the tasks' own note, leaving out the one they're all under. */
    private ownHeadingRows(tasks: Task[], path: string): PaletteItem[] {
        const headings = this.headingsOf(path);
        // The heading the tasks all sit under, by its line so a heading of
        // the same name elsewhere is still offered; '' is above the first.
        const places = new Set(tasks.map(task => (task.section === undefined ? '' : `${task.sectionLine ?? task.section}`)));
        const here = places.size === 1 ? [...places][0] : null;
        // Headings that share a name say which is which by the heading above them.
        const counts = new Map<string, number>();
        for (const heading of headings) counts.set(heading.title, (counts.get(heading.title) ?? 0) + 1);
        const parentOf = (index: number) => {
            for (let i = index - 1; i >= 0; i--) if (headings[i].level < headings[index].level) return headings[i].title;
            return undefined;
        };
        const loose = this.allTasks.some(task => task.filePath === path && !task.section);
        const choices: Array<{ heading: string; line: number; level: number; parent?: string }> = headings
            .map((heading, index) => ({ heading: heading.title, line: heading.line, level: heading.level, parent: (counts.get(heading.title) ?? 0) > 1 ? parentOf(index) : undefined }))
            .filter(choice => `${choice.line}` !== here);
        if (loose && here !== '') choices.unshift({ heading: '', line: -1, level: 0 });
        return choices.map(choice => ({
            id: `heading:${choice.line}`,
            section: '',
            icon: choice.heading ? 'heading' : 'list',
            label: choice.heading || t('tasksTab.palette.noHeading'),
            sublabel: choice.parent,
            detail: choice.level ? '#'.repeat(choice.level) : undefined,
            run: () => void this.moveTasksTo(tasks, { kind: 'heading', heading: choice.heading, line: choice.line === -1 ? undefined : choice.line }, choice.heading || t('tasksTab.palette.noHeading'))
        }));
    }

    /** The move page's rows for a heading named in the query that the tasks' note doesn't have yet. */
    private newHeadingMoveRows(tasks: Task[], path: string, query: string): PaletteItem[] {
        const name = query.trim();
        const headings = this.headingsOf(path);
        if (!name || headings.some(heading => heading.title.toLowerCase() === name.toLowerCase())) return [];
        const level = newHeadingLevel(headings, tasks[0].section);
        const last = this.readJson<'top' | 'bottom'>(STORAGE.newHeading, 'bottom');
        const order: Array<'top' | 'bottom'> = last === 'top' ? ['top', 'bottom'] : ['bottom', 'top'];
        return order.map(where => ({
            id: `new-heading:${where}`,
            section: '',
            icon: where === 'top' ? 'arrow-up-to-line' : 'arrow-down-to-line',
            label: t(where === 'top' ? 'tasksTab.quickAdd.createHeadingTop' : 'tasksTab.quickAdd.createHeadingBottom', { heading: name, note: this.noteInfo.basename(path) }),
            run: () => {
                this.writeJson(STORAGE.newHeading, where);
                void this.moveTasksTo(tasks, { kind: 'new-heading', heading: name, level, where }, name);
            }
        }));
    }

    /**
     * Moves tasks into another note, with their notes and subtasks: among
     * its loose tasks, or under one of its headings. The tasks can come from
     * several notes. Rows that leave the list fade where they stood, and the
     * notice offers a way to go and see them when they've gone.
     */
    private async moveToNote(tasks: Task[], path: string, target: MoveTarget, label: string): Promise<boolean> {
        if (this.sharedNote(tasks) === path) return this.moveTasksTo(tasks, target, label);
        const result = await this.writer.moveToNote(tasks, path, target);
        if (!result) {
            this.toast(t('tasksTab.notices.notMoved'), false);
            return false;
        }
        const paths = result.changes.map(change => change.path);
        await this.refreshFiles(paths);
        this.followMoves(result.lineMaps);
        this.selected.clear();
        this.highlightKey = null;
        this.render(true, true);
        const keys = result.landed.map(line => `${path}:${line}`);
        const shown = this.revealAdded(keys, true);

        const text = tasks.length === 1
            ? t('tasksTab.notices.movedToOne', { task: truncate(this.plainText(tasks[0]), 40), heading: label })
            : t('tasksTab.notices.movedToMany', { count: tasks.length, heading: label });
        this.undoStack.push({
            label: text,
            undo: async () => {
                for (const change of [...result.changes].reverse()) await this.writer.undoRange(change);
                await this.refreshFiles(paths);
                this.render(true);
            }
        });
        if (this.undoStack.length > 50) this.undoStack.shift();
        this.toast(text, true, shown ? undefined : {
            label: t('tasksTab.actions.show'),
            run: () => {
                this.pendingReveal = { keys, scroll: true };
                this.setList({ kind: 'note', path });
                this.revealAdded(keys, true);
            }
        });
        return true;
    }

    /**
     * Moves tasks within their note, then slides every row that moved to its
     * new place and keeps the selection on the same tasks. `reveal` scrolls
     * the moved tasks into view with a glow, for a move made from the palette
     * that may send them far down the list.
     */
    private async moveTasksTo(tasks: Task[], target: MoveTarget, heading: string | null, reveal = true): Promise<boolean> {
        const path = this.sharedNote(tasks);
        if (!path) {
            this.toast(t('tasksTab.notices.notMoved'), false);
            return false;
        }
        const result = await this.writer.moveTasks(path, tasks, target);
        if (!result) {
            this.toast(t('tasksTab.notices.notMoved'), false);
            return false;
        }
        await this.refreshFile(path);
        this.followMove(path, result.lineMap);
        this.render(true);
        if (reveal) {
            this.selected.clear();
            this.highlightKey = null;
            this.paintSelection();
            this.revealAdded(result.landed.map(line => `${path}:${line}`), true);
        }

        const label = heading === null
            ? this.countLabel('moved', tasks)
            : tasks.length === 1
                ? t('tasksTab.notices.movedToOne', { task: truncate(this.plainText(tasks[0]), 40), heading })
                : t('tasksTab.notices.movedToMany', { count: tasks.length, heading });
        this.pushRangeUndo(label, result.change);
        return true;
    }

    /**
     * Line numbers are the tasks' identity, so after lines in a note move,
     * everything that refers to a task there is carried over to its new
     * line, and its row slides from where it was.
     */
    private followMove(path: string, lineMap: Map<number, number>): void {
        this.followMoves(new Map([[path, lineMap]]));
    }

    /** The same, across several notes; a task whose line went is let go. */
    private followMoves(lineMaps: Map<string, Map<number, number>>): void {
        const rekey = (key: string): string | null => {
            const split = key.lastIndexOf(':');
            const lineMap = lineMaps.get(key.slice(0, split));
            if (!lineMap) return key;
            const line = lineMap.get(Number(key.slice(split + 1)));
            return line === undefined ? null : `${key.slice(0, split)}:${line}`;
        };
        this.selected = new Set([...this.selected].map(rekey).filter((key): key is string => key !== null));
        if (this.highlightKey) this.highlightKey = rekey(this.highlightKey);
        if (this.expandedKey) this.expandedKey = rekey(this.expandedKey);
        const remap = new Map<string, string>();
        for (const [path, lineMap] of lineMaps) {
            for (const [from, to] of lineMap) {
                if (from !== to) remap.set(`task:${path}:${from}`, `task:${path}:${to}`);
            }
        }
        this.flipRemap = remap;
    }

    /** Offers to put back a run of replaced lines, in a notice and on the undo stack. */
    private pushRangeUndo(label: string, change: RangeChange): void {
        this.undoStack.push({
            label,
            undo: async () => {
                await this.writer.undoRange(change);
                await this.refreshFile(change.path);
                this.render(true);
            }
        });
        if (this.undoStack.length > 50) this.undoStack.shift();
        this.toast(label, true);
    }

    // ── Moving headings ─────────────────────────────────────────────────

    /**
     * A heading's group in a note's list, for dragging it. The loose tasks
     * above the first heading and the note's title stay pinned. Null for
     * any other group.
     */
    private headingGroupOf(el: HTMLElement): { path: string; line?: number; title?: string; pinned: boolean } | null {
        const group = this.groupEls.get(el);
        const add = group?.kind === 'heading' ? group.add : undefined;
        if (!add?.path) return null;
        if (!add.heading || add.headingLine === undefined) return { path: add.path, pinned: true };
        const title = titleOf(this.headingsOf(add.path));
        return { path: add.path, line: add.headingLine, title: add.heading, pinned: title?.line === add.headingLine };
    }

    /** The note a right-click landed on: a note's group header, or the title of a note's list. */
    private noteAt(target: HTMLElement): string | null {
        if (target.closest('.sh-tasks-title') && this.list.kind === 'note' && this.list.path) return this.list.path;
        const header = target.closest<HTMLElement>('.sh-group-header');
        const group = header?.parentElement ? this.groupEls.get(header.parentElement) : undefined;
        return group?.kind === 'note' ? group.key.slice('note:'.length) : null;
    }

    /**
     * The heading a right-click or long press landed on, when it can move:
     * a heading's group in a note's list, or a heading inside a note's group
     * in the other lists.
     */
    private headingAt(target: HTMLElement): (HeadingRef & { path: string }) | null {
        const header = target.closest<HTMLElement>('.sh-group-header');
        if (header?.parentElement) {
            const info = this.headingGroupOf(header.parentElement);
            return info && !info.pinned && info.line !== undefined ? { path: info.path, line: info.line, title: info.title ?? '' } : null;
        }
        const section = target.closest<HTMLElement>('.sh-section-title');
        const group = section?.parentElement ? this.groupEls.get(section.parentElement) : undefined;
        if (!section || group?.kind !== 'note' || section.dataset.line === undefined) return null;
        const path = group.key.slice('note:'.length);
        const line = Number(section.dataset.line);
        if (titleOf(this.headingsOf(path))?.line === line) return null;
        return { path, line, title: section.dataset.heading ?? '' };
    }

    /**
     * A page of the note's headings to put a heading above, with the bottom
     * of the note last. The headings inside its own section, and the one
     * right after it, aren't offered, since moving there changes nothing.
     */
    private moveHeadingStage(path: string, heading: HeadingRef): PaletteStage {
        const headings = this.headingsOf(path);
        const title = titleOf(headings);
        const end = headingSectionEnd(headings, heading.line);
        // Headings that share a name say which is which by the heading above them.
        const counts = new Map<string, number>();
        for (const candidate of headings) counts.set(candidate.title, (counts.get(candidate.title) ?? 0) + 1);
        const parentOf = (index: number) => {
            for (let i = index - 1; i >= 0; i--) if (headings[i].level < headings[index].level) return headings[i].title;
            return undefined;
        };
        return {
            title: `${t('tasksTab.actions.moveHeading')} · ${heading.title}`,
            placeholder: t('tasksTab.palette.moveHeadingPlaceholder'),
            items: () => headings
                .map((candidate, index) => ({ candidate, index }))
                .filter(({ candidate }) => candidate !== title && (candidate.line < heading.line || candidate.line > end))
                .map(({ candidate, index }) => ({
                    id: `heading:${candidate.line}`,
                    section: '',
                    icon: 'heading',
                    label: candidate.title,
                    sublabel: (counts.get(candidate.title) ?? 0) > 1 ? parentOf(index) : undefined,
                    detail: '#'.repeat(candidate.level),
                    run: () => void this.moveHeadingTo(path, heading, { kind: 'before', line: candidate.line, title: candidate.title })
                })),
            footer: () => end === Infinity ? [] : [{
                id: 'bottom',
                section: '',
                icon: 'arrow-down-to-line',
                label: t('tasksTab.palette.bottomOfNote'),
                run: () => void this.moveHeadingTo(path, heading, { kind: 'bottom' })
            }]
        };
    }

    /**
     * Moves a heading, with everything under it, then slides the list to
     * match. The notice says where it went and can undo it.
     */
    private async moveHeadingTo(path: string, heading: HeadingRef, target: HeadingTarget): Promise<boolean> {
        const result = await this.writer.moveHeading(path, heading, target);
        if (!result) {
            this.toast(t('tasksTab.notices.headingNotMoved'), false);
            return false;
        }
        await this.refreshFile(path);
        this.followMove(path, result.lineMap);
        this.render(true);
        const label = target.kind === 'bottom'
            ? t('tasksTab.notices.headingMovedBottom', { heading: heading.title })
            : t('tasksTab.notices.headingMovedAbove', { heading: heading.title, target: target.title });
        this.pushRangeUndo(label, result.change);
        return true;
    }

    // ── New heading ─────────────────────────────────────────────────────

    /** On a note's own list, grouped by its headings. */
    private canAddHeading(): boolean {
        return this.list.kind === 'note' && !!this.list.path && this.loaded
            && resolveGroupMode(this.list, this.display().group) === 'heading'
            && this.app.vault.getAbstractFileByPath(this.list.path) instanceof TFile;
    }

    /**
     * A heading typed in place at the top of the note's headings, as Things
     * adds one to a project. ↵ or clicking away adds it; Escape, or leaving
     * it empty, doesn't. It stays in the list while it has no tasks.
     */
    private startNewHeading(): void {
        if (!this.canAddHeading() || this.list.kind !== 'note') return;
        if (this.newHeadingField?.isConnected) {
            this.newHeadingField.querySelector('textarea')?.focus();
            return;
        }
        const path = this.list.path;
        this.setExpanded(null);

        // Where the note will have it: above its first heading, under the
        // note's title and any loose tasks at the top.
        const title = titleOf(this.headingsOf(path));
        const firstHeading = Array.from(this.column.querySelectorAll<HTMLElement>(':scope > .sh-group.is-heading')).find(el => {
            const line = this.groupEls.get(el)?.add?.headingLine;
            return line !== undefined && line !== title?.line;
        });
        const groupEl = createDiv({ cls: 'sh-group is-heading is-new-heading' });
        const empty = this.column.querySelector(':scope > .sh-tasks-empty');
        if (firstHeading) this.column.insertBefore(groupEl, firstHeading);
        else if (empty) empty.replaceWith(groupEl);
        else this.column.appendChild(groupEl);
        this.newHeadingField = groupEl;

        const label = groupEl.createDiv({ cls: 'sh-group-header' }).createDiv({ cls: 'sh-group-label' });
        const editor = label.createEl('textarea', { cls: 'sh-title-editor is-heading' });
        editor.rows = 1;
        editor.spellcheck = true;
        editor.placeholder = t('tasksTab.actions.newHeading');
        editor.setAttr('enterkeyhint', 'done');
        editor.setAttr('aria-label', t('tasksTab.actions.newHeading'));
        for (const type of ['click', 'dblclick', 'mousedown', 'pointerdown'] as const) {
            editor.addEventListener(type, (event) => event.stopPropagation());
        }
        const fit = () => {
            editor.setCssProps({ height: 'auto' });
            editor.setCssProps({ height: `${editor.scrollHeight}px` });
        };

        let done = false;
        // Caught at the window, where Obsidian's own hotkeys listen, so
        // Escape and ↵ reach the field first.
        const onWindowKey = (event: KeyboardEvent) => {
            if (document.activeElement !== editor || event.isComposing) return;
            if (event.key === 'Escape' || event.key === 'Enter') {
                event.preventDefault();
                event.stopImmediatePropagation();
                void finish(event.key === 'Enter').then(() => this.focusList());
            }
        };
        window.addEventListener('keydown', onWindowKey, true);

        const finish = async (save: boolean) => {
            if (done) return;
            done = true;
            window.removeEventListener('keydown', onWindowKey, true);
            const name = editor.value.replace(/\s+/g, ' ').trim();
            if (!save || name === '') {
                this.newHeadingField = null;
                this.render();
                return;
            }
            editor.disabled = true;
            await this.addHeading(path, name);
            this.newHeadingField = null;
        };

        editor.addEventListener('input', fit);
        editor.addEventListener('blur', () => void finish(true));
        groupEl.scrollIntoView({ block: 'nearest' });
        editor.focus();
        fit();
    }

    /** Writes a heading at the top of the note's headings and keeps it in the list. */
    private async addHeading(path: string, name: string): Promise<void> {
        const level = newHeadingLevel(this.headingsOf(path), undefined);
        const file = this.app.vault.getAbstractFileByPath(path);
        // The heading shows once Obsidian has read the note again.
        const read = file instanceof TFile ? this.noteReadAgain(file) : Promise.resolve();
        const placed = await this.writer.addHeading(path, name, level, 'top');
        if (!placed) {
            new Notice(t('tasksTab.notices.noteMissing'));
            this.render();
            return;
        }
        // A heading by that name was there already: it's the one kept.
        const existing = placed.added.length === 0
            ? this.headingsOf(path).find(heading => heading.title.toLowerCase() === name.toLowerCase())?.title ?? name
            : name;
        this.plugin.settings.keptHeadings = keepHeading(this.plugin.settings.keptHeadings, path, existing);
        await this.plugin.saveSettings();
        if (placed.added.length > 0) await read;
        await this.refreshFile(path);
        this.render(true);

        const label = t('tasksTab.notices.headingAdded', { heading: truncate(existing, 40) });
        this.undoStack.push({
            label,
            undo: async () => {
                if (placed.added.length > 0) await this.writer.remove(path, placed.at, placed.added);
                const kept = forgetHeading(this.plugin.settings.keptHeadings, path, existing);
                if (kept) {
                    this.plugin.settings.keptHeadings = kept;
                    await this.plugin.saveSettings();
                }
                await this.refreshFile(path);
                this.render(true);
            }
        });
        if (this.undoStack.length > 50) this.undoStack.shift();
        this.toast(label, true);
    }

    /** Resolves when Obsidian has read the note's headings again, or after a second. */
    private noteReadAgain(file: TFile): Promise<void> {
        return new Promise(resolve => {
            const ref = this.app.metadataCache.on('changed', (changed) => {
                if (changed.path !== file.path) return;
                this.app.metadataCache.offref(ref);
                window.clearTimeout(timer);
                resolve();
            });
            const timer = window.setTimeout(() => {
                this.app.metadataCache.offref(ref);
                resolve();
            }, 1000);
        });
    }

    /** A heading renamed or deleted in the tab is kept, or forgotten, along with it. */
    private renameKept(path: string, from: string, to: string | null): void {
        const kept = to === null
            ? forgetHeading(this.plugin.settings.keptHeadings, path, from)
            : renamedKeptHeading(this.plugin.settings.keptHeadings, path, from, to);
        if (!kept) return;
        this.plugin.settings.keptHeadings = kept;
        void this.plugin.saveSettings();
    }

    // ── Editing headings ────────────────────────────────────────────────

    /** What a heading's menu offers: add under it, rename it, change its level, move it, open it, link to it, delete it. */
    private headingMenuItems(heading: HeadingRef & { path: string }): GlassMenuItem[] {
        const { path } = heading;
        const name = { heading: heading.title };
        return [
            { label: t('tasksTab.actions.addHere'), icon: 'plus', run: () => this.openQuickAdd(this.prefillFor({ path, heading: heading.title, headingLine: heading.line })) },
            { label: t('tasksTab.actions.renameHeading'), icon: 'pencil', divider: true, run: () => this.startHeadingRename(heading) },
            { label: t('tasksTab.actions.changeLevel'), icon: 'chevrons-up-down', run: () => this.openPalette(this.headingLevelStage(heading)) },
            { label: t('tasksTab.actions.moveHeading'), icon: 'heading', run: () => this.openPalette(this.moveHeadingStage(path, heading)) },
            { label: t('tasksTab.actions.openInNote'), icon: 'arrow-up-right', divider: true, run: () => void this.openPath(path, heading.line) },
            { label: t('tasksTab.actions.copyLink'), icon: 'link', run: () => void this.copyHeadingLink(heading) },
            { label: t('tasksTab.actions.deleteHeading'), icon: 'eraser', divider: true, run: () => void this.editHeading(path, lines => removeHeading(lines, heading), t('tasksTab.notices.headingDeleted', name)).then(ok => ok && this.renameKept(path, heading.title, null)) },
            { label: t('tasksTab.actions.deleteSection'), icon: 'trash-2', destructive: true, run: () => void this.editHeading(path, lines => deleteSection(lines, heading), t('tasksTab.notices.sectionDeleted', name)).then(ok => ok && this.renameKept(path, heading.title, null)) }
        ];
    }

    /**
     * Makes one edit to a heading, then redraws. Tasks below lines that came
     * out keep their selection. The notice says what happened and can undo it.
     */
    private async editHeading(path: string, edit: (lines: string[]) => HeadingEdit | null, label: string): Promise<boolean> {
        const result = await this.writer.editHeading(path, edit);
        if (!result) {
            this.toast(t('tasksTab.notices.headingNotChanged'), false);
            return false;
        }
        await this.refreshFile(path);
        if (result.change.before.length !== result.change.after.length) this.followMove(path, result.lineMap);
        this.render(true);
        this.pushRangeUndo(label, result.change);
        return true;
    }

    /** The element showing a heading's name in the list, looked up again in case the list redrew. */
    private headingNameEl(path: string, line: number): HTMLElement | null {
        for (const groupEl of Array.from(this.column.querySelectorAll<HTMLElement>('.sh-group'))) {
            const group = this.groupEls.get(groupEl);
            if (group?.kind === 'heading' && group.add?.path === path && group.add.headingLine === line) {
                return groupEl.querySelector<HTMLElement>(':scope > .sh-group-header .sh-group-title');
            }
            if (group?.kind === 'note' && group.key === `note:${path}`) {
                const section = groupEl.querySelector<HTMLElement>(`:scope > .sh-section-title[data-line="${line}"]`);
                if (section) return section;
            }
        }
        return null;
    }

    /**
     * A heading's name, edited in place. ↵ or clicking away saves and Escape
     * puts it back. Links to the heading follow the new name.
     */
    private startHeadingRename(heading: HeadingRef & { path: string }): void {
        const shown = this.headingNameEl(heading.path, heading.line);
        if (!shown) return;
        const original = shown.getText();
        const inSection = shown.hasClass('sh-section-title');
        const editor = createEl('textarea', { cls: 'sh-title-editor is-heading' });
        editor.value = heading.title;
        editor.rows = 1;
        editor.spellcheck = true;
        editor.setAttr('enterkeyhint', 'done');
        editor.setAttr('aria-label', t('tasksTab.actions.renameHeading'));
        if (inSection) {
            shown.empty();
            shown.appendChild(editor);
        } else {
            shown.replaceWith(editor);
        }
        // Clicks in the field stay there, since a click on the header folds the group.
        for (const type of ['click', 'dblclick', 'mousedown', 'pointerdown'] as const) {
            editor.addEventListener(type, (event) => event.stopPropagation());
        }
        const fit = () => {
            editor.setCssProps({ height: 'auto' });
            editor.setCssProps({ height: `${editor.scrollHeight}px` });
        };

        let done = false;
        // Caught at the window, where Obsidian's own hotkeys listen, so
        // Escape and ↵ reach the field first.
        const onWindowKey = (event: KeyboardEvent) => {
            if (document.activeElement !== editor || event.isComposing) return;
            if (event.key === 'Escape' || event.key === 'Enter') {
                event.preventDefault();
                event.stopImmediatePropagation();
                void finish(event.key === 'Enter').then(() => this.focusList());
            }
        };
        window.addEventListener('keydown', onWindowKey, true);

        const finish = async (save: boolean) => {
            if (done) return;
            done = true;
            window.removeEventListener('keydown', onWindowKey, true);
            const words = editor.value.replace(/\s+/g, ' ').trim();
            const changed = save && words !== '' && words !== heading.title;
            if (!inSection && editor.isConnected) editor.replaceWith(shown);
            shown.setText(changed ? words : original);
            if (changed) await this.renameHeadingTo(heading, words);
        };

        editor.addEventListener('input', fit);
        editor.addEventListener('blur', () => void finish(true));
        editor.focus();
        editor.select();
        fit();
    }

    /**
     * Renames a heading, then points every link to it at the new name, in
     * this note and in others. One Undo puts the heading and the links back.
     */
    private async renameHeadingTo(heading: HeadingRef & { path: string }, words: string): Promise<boolean> {
        const { path } = heading;
        // Found before the rename, while the links still lead to the heading.
        const links = this.linksToHeading(path, heading.line);
        const result = await this.writer.editHeading(path, lines => renameHeading(lines, heading, words));
        if (!result) {
            this.toast(t('tasksTab.notices.headingNotChanged'), false);
            this.render(true);
            return false;
        }
        this.renameKept(path, heading.title, words);
        const safe = linkSafeHeading(words);
        const linkChanges: LineChange[] = [];
        let updated = 0;
        for (const [source, found] of links) {
            const spans: TextSpan[] = [];
            for (const link of found) {
                const after = retargetLink(link.before, safe);
                if (after && after !== link.before) spans.push({ ...link, after });
            }
            const { changes, count } = await this.writer.replaceSpans(source, spans);
            linkChanges.push(...changes);
            updated += count;
        }
        const remembered = this.readJson<Destination | null>(STORAGE.destination, null);
        if (remembered?.path === path && remembered.heading === heading.title) {
            this.writeJson(STORAGE.destination, { ...remembered, heading: words });
        }
        const touched = [path, ...linkChanges.map(change => change.path)];
        await this.refreshFiles(touched);
        this.render(true);

        const label = updated === 0
            ? t('tasksTab.notices.headingRenamed', { heading: truncate(words, 40) })
            : t(updated === 1 ? 'tasksTab.notices.headingRenamedLink' : 'tasksTab.notices.headingRenamedLinks', { heading: truncate(words, 40), count: updated });
        this.undoStack.push({
            label,
            undo: async () => {
                await this.writer.undo(linkChanges);
                await this.writer.undoRange(result.change);
                await this.refreshFiles(touched);
                this.render(true);
            }
        });
        if (this.undoStack.length > 50) this.undoStack.shift();
        this.toast(label, true);
        return true;
    }

    /**
     * Every link that leads to a heading, by the note it's written in: links
     * and embeds in Markdown notes, including the note's own links to itself.
     */
    private linksToHeading(path: string, line: number): Map<string, Array<Omit<TextSpan, 'after'>>> {
        const found = new Map<string, Array<Omit<TextSpan, 'after'>>>();
        const target = this.app.vault.getAbstractFileByPath(path);
        const targetCache = target instanceof TFile ? this.app.metadataCache.getFileCache(target) : null;
        if (!targetCache) return found;
        const sources = new Set([path]);
        for (const [source, destinations] of Object.entries(this.app.metadataCache.resolvedLinks)) {
            if (destinations[path]) sources.add(source);
        }
        for (const source of sources) {
            const file = this.app.vault.getAbstractFileByPath(source);
            if (!(file instanceof TFile) || file.extension !== 'md') continue;
            const cache = this.app.metadataCache.getFileCache(file);
            for (const link of [...(cache?.links ?? []), ...(cache?.embeds ?? [])]) {
                const { path: linkPath, subpath } = parseLinktext(link.link);
                if (!subpath || link.position.start.line !== link.position.end.line) continue;
                const destination = linkPath ? this.app.metadataCache.getFirstLinkpathDest(linkPath, source) : file;
                if (destination?.path !== path) continue;
                const resolved = resolveSubpath(targetCache, subpath);
                if (resolved?.type !== 'heading' || resolved.current.position.start.line !== line) continue;
                const list = found.get(source) ?? [];
                list.push({ line: link.position.start.line, start: link.position.start.col, end: link.position.end.col, before: link.original });
                found.set(source, list);
            }
        }
        return found;
    }

    /**
     * A page of heading levels, H1 to H6, leaving out any that would push a
     * smaller heading under it past six. Those move by the same step.
     */
    private headingLevelStage(heading: HeadingRef & { path: string }): PaletteStage {
        const headings = this.headingsOf(heading.path);
        const current = headings[findHeading(headings, heading)]?.level;
        return {
            title: `${t('tasksTab.actions.changeLevel')} · ${heading.title}`,
            placeholder: t('tasksTab.palette.levelPlaceholder'),
            items: () => levelChoices(headings, heading).map(level => ({
                id: `level:${level}`,
                section: '',
                icon: `heading-${level}`,
                label: t('tasksTab.palette.headingLevel', { level }),
                detail: level === current ? '✓' : '#'.repeat(level),
                keywords: `h${level} ${'#'.repeat(level)}`,
                run: () => {
                    if (level === current) return;
                    void this.editHeading(heading.path, lines => setHeadingLevel(lines, heading, level), t('tasksTab.notices.headingLevelSet', { heading: heading.title, level }));
                }
            }))
        };
    }

    /** Copies a link to a heading, written the way the vault's link settings write links. */
    private async copyHeadingLink(heading: HeadingRef & { path: string }): Promise<void> {
        const file = this.app.vault.getAbstractFileByPath(heading.path);
        if (!(file instanceof TFile)) return;
        const link = this.app.fileManager.generateMarkdownLink(file, '', `#${linkSafeHeading(heading.title)}`);
        await navigator.clipboard.writeText(link);
        this.toast(t('tasksTab.notices.headingLinkCopied', { heading: truncate(heading.title, 40) }), false);
    }

    /** What a task's status reads as, naming its alternate marker when it has one. */
    private statusLabel(task: Task): string {
        const marker = statusOf(task) === 'todo' && !task.priority ? markerDef(task.marker) : undefined;
        return marker ? t(`tasksTab.markers.${marker.id}`) : t(`tasksTab.status.${statusOf(task)}`);
    }

    private shortcutsStage(): PaletteStage {
        const rows: Array<[string, string]> = [
            ['J / K', 'moveHighlight'],
            ['X', 'select'],
            ['⇧J / ⇧K', 'extendSelection'],
            ['Space', 'expand'],
            ['↵', 'openInNote'],
            ['⌘↵', 'openToSide'],
            ['E', 'complete'],
            ['⌥E', 'cancel'],
            ['⌘⌫', 'delete'],
            ['T', 'setDate'],
            ['⇧T', 'removeDate'],
            ['⌃] / ⌃[', 'nudgeDate'],
            ['1 2 3 / 0', 'setPriority'],
            ['S', 'setStatus'],
            ['M', 'move'],
            ['R', 'rename'],
            ['Q', 'addTask'],
            ['A', 'addSubtask'],
            ['⌘⇧N', 'newHeading'],
            ['⌘K  /', 'search'],
            [this.inSidebar() ? 'G then N T U A I Q D' : 'G then T U A I Q D', 'goTo'],
            ['⇧V', 'display'],
            ['[', 'toggleSidebar'],
            ['⌘Z', 'undo'],
            ['Esc', 'escape']
        ];
        return {
            title: t('tasksTab.actions.shortcuts'),
            placeholder: t('tasksTab.palette.shortcutsPlaceholder'),
            items: () => rows.map(([keys, action]) => ({
                id: `key:${action}`,
                section: '',
                icon: 'keyboard',
                label: t(`tasksTab.shortcuts.${action}`),
                detail: keys
            }))
        };
    }

    // ── Context menu ────────────────────────────────────────────────────

    private showRowMenu(task: Task, event: MouseEvent): void {
        const tasks = this.selected.has(taskKey(task)) ? this.targets() : [task];
        const allDone = tasks.every(candidate => statusOf(candidate) === 'done');
        const items: GlassMenuItem[] = [
            { label: allDone ? t('tasksTab.actions.reopen') : t('tasksTab.actions.complete'), icon: allDone ? 'rotate-ccw' : 'check', detail: shortcut('E'), run: () => void this.toggleComplete(tasks) },
            { label: t('tasksTab.actions.setDate'), icon: 'calendar', detail: shortcut('T'), run: () => this.openPalette(this.dateStage(tasks)) },
            { label: t('tasksTab.actions.setPriority'), icon: 'flag', detail: shortcut('1–3'), run: () => this.openPalette(this.priorityStage(tasks)) },
            { label: t('tasksTab.actions.setStatus'), icon: 'circle-dot', detail: shortcut('S'), run: () => this.openPalette(this.statusStage(tasks)) }
        ];
        items.push({ label: t('tasksTab.actions.move'), icon: 'folder-input', detail: shortcut('M'), run: () => this.openMoveStage(tasks) });
        if (tasks.length === 1) {
            items.push(
                { label: t('tasksTab.actions.addSubtask'), icon: 'corner-down-right', detail: shortcut('A'), divider: true, run: () => this.addSubtask(task) },
                { label: t('tasksTab.actions.openInNote'), icon: 'arrow-up-right', detail: shortcut('↵'), divider: true, run: () => void this.openTask(task) },
                { label: t('tasksTab.actions.openToSide'), icon: 'columns-2', detail: shortcut('⌘↵'), run: () => void this.openTask(task, true) }
            );
        }
        items.push(
            { label: t('tasksTab.actions.copy'), icon: 'copy', divider: tasks.length > 1, run: () => void this.copyTasks(tasks) },
            { label: t('tasksTab.actions.cancel'), icon: 'circle-slash', detail: shortcut('⌥E'), divider: true, run: () => void this.setStatus(tasks, 'cancelled') },
            { label: t('tasksTab.actions.delete'), icon: 'trash-2', detail: shortcut('⌘⌫'), destructive: true, run: () => this.deleteTasks(tasks) }
        );
        this.closeMenu();
        this.glassMenu.showAtEvent(event, items, () => this.focusList());
    }

    // ── Display menu (glass) ────────────────────────────────────────────

    private openDisplayMenu(anchor: HTMLElement): void {
        if (this.menuEl) {
            this.closeMenu();
            return;
        }
        this.palette.close();

        const menu = this.main.createDiv({ cls: 'sh-glass sh-menu' });
        this.menuEl = menu;
        // The button sits at the bottom, so the menu opens upward from it.
        menu.addClass('is-up');
        const place = () => {
            const host = this.main.getBoundingClientRect();
            const rect = anchor.getBoundingClientRect();
            menu.setCssProps({
                bottom: `${host.bottom - rect.top + 10}px`,
                right: `${Math.max(12, host.right - rect.right)}px`
            });
        };
        place();

        const paint = () => {
            menu.empty();
            const display = this.display();
            const groups: Array<[GroupMode, string]> = [
                ['auto', t('tasksTab.display.groupAuto')],
                ['note', t('tasksTab.display.groupNote')],
                ['date', t('tasksTab.display.groupDate')],
                ['priority', t('tasksTab.display.groupPriority')],
                ['none', t('tasksTab.display.groupNone')]
            ];
            const sorts: Array<[SortMode, string]> = [
                ['file', t('tasksTab.display.sortFile')],
                ['date', t('tasksTab.display.sortDate')],
                ['priority', t('tasksTab.display.sortPriority')],
                ['alpha', t('tasksTab.display.sortAlpha')]
            ];

            menu.createDiv({ cls: 'sh-menu-section', text: t('tasksTab.display.groupBy') });
            for (const [mode, label] of groups) this.menuRow(menu, label, display.group === mode, () => this.setDisplay({ group: mode }), paint);
            menu.createDiv({ cls: 'sh-menu-section', text: t('tasksTab.display.sortBy') });
            for (const [mode, label] of sorts) this.menuRow(menu, label, display.sort === mode, () => this.setDisplay({ sort: mode }), paint);
            menu.createDiv({ cls: 'sh-menu-divider' });
            // Completed tasks belong to a note's own list; the smart lists are
            // open work (and Done is all completed), so the toggles live here.
            // Every row is always there, dimmed when it doesn't apply, so the
            // menu keeps its size as the toggles change.
            if (this.list.kind === 'note') {
                this.menuToggle(menu, t('tasksTab.display.showCompleted'), display.showCompleted, () => this.setDisplay({ showCompleted: !display.showCompleted }), paint);
                this.menuToggle(menu, t('tasksTab.display.completedLast'), display.completedLast, () => this.setDisplay({ completedLast: !display.completedLast }), paint, !display.showCompleted);
            }
            this.menuToggle(menu, t('tasksTab.display.showContext'), display.showContext, () => this.setDisplay({ showContext: !display.showContext }), paint);
            menu.createDiv({ cls: 'sh-menu-divider' });
            const changed = this.isDisplayChanged();
            const reset = menu.createDiv({ cls: 'sh-menu-item is-quiet' });
            reset.toggleClass('is-disabled', !changed);
            reset.createDiv({ cls: 'sh-menu-label', text: t('tasksTab.display.reset') });
            if (changed) {
                reset.addEventListener('click', () => {
                    delete this.displayByList[listKey(this.list)];
                    this.writeJson(STORAGE.display, this.displayByList);
                    this.render();
                    paint();
                });
            }
        };
        paint();

        const outside = (event: MouseEvent) => {
            if (!menu.contains(event.target as Node) && !anchor.contains(event.target as Node)) this.closeMenu();
        };
        window.setTimeout(() => document.addEventListener('mousedown', outside, true));
        this.menuCleanup = () => document.removeEventListener('mousedown', outside, true);
    }

    private menuRow(menu: HTMLElement, label: string, checked: boolean, run: () => void, repaint: () => void): void {
        const row = menu.createDiv({ cls: 'sh-menu-item' });
        const check = row.createDiv({ cls: 'sh-menu-check' });
        if (checked) setIcon(check, 'check');
        row.createDiv({ cls: 'sh-menu-label', text: label });
        row.addEventListener('click', () => {
            run();
            repaint();
        });
    }

    private menuToggle(menu: HTMLElement, label: string, on: boolean, run: () => void, repaint: () => void, disabled = false): HTMLElement {
        const row = menu.createDiv({ cls: 'sh-menu-item' });
        row.toggleClass('is-disabled', disabled);
        row.createDiv({ cls: 'sh-menu-label', text: label });
        const toggle = row.createDiv({ cls: 'sh-menu-toggle' });
        // The menu is redrawn on every change, so the switch just flipped is
        // drawn the old way first and then slides across.
        if (label === this.flippedToggle) {
            toggle.toggleClass('is-on', !on);
            toggle.getBoundingClientRect();
        }
        toggle.toggleClass('is-on', on);
        if (disabled) return row;
        row.addEventListener('click', () => {
            this.flippedToggle = label;
            run();
            repaint();
            this.flippedToggle = null;
        });
        return row;
    }

    private closeMenu(): void {
        this.menuCleanup?.();
        this.menuCleanup = null;
        this.menuEl?.remove();
        this.menuEl = null;
    }

    // ── Bulk bar and toast ──────────────────────────────────────────────

    private renderBulkbar(): void {
        const bar = this.bulkbar;
        if (!bar) return;
        const count = this.selected.size;
        bar.toggleClass('is-visible', count > 0);
        this.main.toggleClass('has-bulkbar', count > 0);
        if (count === 0) {
            bar.empty();
            return;
        }
        bar.empty();
        const clear = bar.createEl('button', { cls: 'sh-bar-button' });
        setIcon(clear, 'x');
        setTooltip(clear, t('tasksTab.bulk.clear'), { placement: 'top' });
        clear.addEventListener('click', () => {
            this.selected.clear();
            this.paintSelection();
        });
        bar.createDiv({ cls: 'sh-bulk-count', text: t('tasksTab.bulk.selected', { count }) });
        bar.createDiv({ cls: 'sh-bar-divider' });

        const targets = () => this.targets();
        const allDone = targets().every(task => statusOf(task) === 'done');
        const complete = this.bulkButton(bar, allDone ? 'rotate-ccw' : 'check', allDone ? t('tasksTab.actions.reopen') : t('tasksTab.actions.complete'), 'E', () => void this.toggleComplete(targets()));
        complete.addClass('is-primary');
        this.bulkButton(bar, 'calendar', t('tasksTab.actions.setDate'), 'T', () => this.openPalette(this.dateStage(targets())));
        this.bulkButton(bar, 'flag', t('tasksTab.actions.setPriority'), '1–3', () => this.openPalette(this.priorityStage(targets())));
        this.bulkButton(bar, 'circle-dot', t('tasksTab.actions.setStatus'), 'S', () => this.openPalette(this.statusStage(targets())));
        this.bulkButton(bar, 'folder-input', t('tasksTab.actions.move'), 'M', () => this.openMoveStage(targets()));
        this.bulkButton(bar, 'copy', t('tasksTab.actions.copy'), '', () => void this.copyTasks(targets()));
        bar.createDiv({ cls: 'sh-bar-divider' });
        this.bulkButton(bar, 'trash-2', t('tasksTab.actions.delete'), '⌘⌫', () => this.deleteTasks(targets())).addClass('is-destructive');
    }

    private bulkButton(bar: HTMLElement, icon: string, label: string, key: string, run: () => void): HTMLElement {
        const button = bar.createEl('button', { cls: 'sh-bar-button' });
        setIcon(button, icon);
        setTooltip(button, key ? withShortcut(label, key) : label, { placement: 'top' });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            run();
        });
        return button;
    }

    private toast(message: string, undoable: boolean, action?: { label: string; run: () => void }): void {
        if (this.toastTimer) window.clearTimeout(this.toastTimer);
        this.toastEl?.remove();
        const toast = this.main.createDiv({ cls: 'sh-glass sh-toast' });
        this.toastEl = toast;
        toast.createSpan({ cls: 'sh-toast-text', text: message });
        if (action) {
            const button = toast.createEl('button', { cls: 'sh-link-button', text: action.label });
            button.addEventListener('click', () => {
                toast.remove();
                action.run();
            });
        }
        if (undoable) {
            const undo = toast.createEl('button', { cls: 'sh-link-button', text: t('tasksTab.actions.undo') });
            undo.addEventListener('click', () => {
                toast.remove();
                void this.undo();
            });
        }
        toast.setAttr('role', 'status');
        toast.setAttr('aria-live', 'polite');
        window.requestAnimationFrame(() => toast.addClass('is-visible'));
        // It waits while the pointer is on it, so Undo is never snatched away.
        const hide = (after: number) => {
            this.toastTimer = window.setTimeout(() => {
                toast.removeClass('is-visible');
                window.setTimeout(() => toast.remove(), 200);
            }, after);
        };
        toast.addEventListener('pointerenter', () => {
            if (this.toastTimer) window.clearTimeout(this.toastTimer);
            this.toastTimer = null;
        });
        toast.addEventListener('pointerleave', () => hide(2500));
        hide(8000);
    }
}

interface DailyNoteOptions {
    folder?: string;
    format?: string;
}

/** The core Daily notes plugin's folder and date format, while it's turned on. */
function dailyNoteOptions(app: App): DailyNoteOptions | null {
    type Internal = { getPluginById?: (id: string) => { enabled?: boolean; instance?: { options?: DailyNoteOptions } } | null };
    const internal = (app as unknown as { internalPlugins?: Internal }).internalPlugins;
    const daily = internal?.getPluginById?.('daily-notes');
    return daily?.enabled ? daily.instance?.options ?? null : null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The right half of the squircle, for the in-progress fill. */
const SQUIRCLE_RIGHT_HALF = 'M12 3c7.2 0 9 1.8 9 9s-1.8 9-9 9Z';

const GLYPH_MARKS: Partial<Record<TaskStatus, string[]>> = {
    done: ['M8 12.4l2.8 2.8L16.2 9.6'],
    cancelled: ['M8.5 12h7'],
    question: ['M9.6 9.6a2.5 2.5 0 0 1 4.85.85c0 1.65-2.45 2.2-2.45 2.2', 'M12 15.9h.01'],
    // Drawn faintly on hover over an open task: the check it's about to get.
    todo: ['M8 12.4l2.8 2.8L16.2 9.6']
};

function svgPath(parent: Element, d: string, cls: string): SVGPathElement {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', cls);
    parent.appendChild(path);
    return path;
}

/**
 * The one leading glyph a row carries, drawn as a squircle to match the
 * sidebar's checkboxes. Status and priority share the checkbox brackets in
 * Markdown, so a task has one or the other and the glyph shows whichever it
 * has: an outline in the priority colour, or a shape for the status (half
 * filled for in progress, a question mark, dashed for cancelled, a filled
 * check for done).
 */
/** Built once per kind of glyph and cloned for every row after that. */
const glyphTemplates = new Map<string, Node[]>();

export function paintGlyph(el: HTMLElement, task: Pick<Task, 'status' | 'priority'> & Partial<Pick<Task, 'completed' | 'marker'>>): void {
    const status = task.status ?? (task.completed ? 'done' : 'todo');
    el.dataset.status = status;
    if (task.priority) el.dataset.priority = String(task.priority);

    // An alternate checkbox ([>], [*], [i] …) is an open task that wears its
    // own icon inside the squircle, in its own colour.
    const marker = status === 'todo' && !task.priority ? markerDef(task.marker) : undefined;
    if (marker) {
        el.dataset.marker = marker.id;
        el.dataset.tone = marker.tone;
    }

    const templateKey = `${status}|${marker?.id ?? ''}`;
    let template = glyphTemplates.get(templateKey);
    if (!template) {
        const scratch = createDiv();
        drawGlyph(scratch, status, marker);
        template = Array.from(scratch.childNodes);
        glyphTemplates.set(templateKey, template);
    }
    for (const node of template) el.appendChild(node.cloneNode(true));
}

function drawGlyph(el: HTMLElement, status: TaskStatus, marker: ReturnType<typeof markerDef>): void {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'sh-glyph-svg');
    svg.setAttribute('aria-hidden', 'true');
    svgPath(svg, SQUIRCLE_PATH, 'sh-glyph-fill');
    if (status === 'in-progress') {
        svgPath(svg, SQUIRCLE_RIGHT_HALF, 'sh-glyph-half').setAttribute('transform', 'translate(12 12) scale(0.6) translate(-12 -12)');
    }
    svgPath(svg, SQUIRCLE_PATH, 'sh-glyph-outline');
    if (!marker) for (const d of GLYPH_MARKS[status] ?? []) svgPath(svg, d, 'sh-glyph-mark');
    el.appendChild(svg);
    if (marker) setIcon(el.createSpan({ cls: 'sh-glyph-icon' }), marker.icon);
}

/** A dashed squircle, for the row that invites a new task. */
function paintEmptyGlyph(el: HTMLElement): void {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'sh-glyph-svg');
    svgPath(svg, SQUIRCLE_PATH, 'sh-glyph-outline');
    el.appendChild(svg);
}

function truncate(text: string, length: number): string {
    return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
