/**
 * Obsidian's own Markdown editor, for a task's notes, so they edit exactly
 * as a note does: live preview, lists, highlights, links, and the hotkeys
 * and editor features the user has set up. Obsidian has no public way to
 * make one, so this borrows the class its embeds use, as the Kanban plugin
 * does. When that class can't be found, `createNotesEditor` returns null and
 * the caller keeps its plain text box.
 */
import { App, Component, Editor, MarkdownView, Platform, Scope, TFile } from 'obsidian';
import { Extension, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder, ViewUpdate } from '@codemirror/view';

/** What the borrowed editor expects of the view that owns it. */
interface EditorOwner {
    app: App;
    file: TFile | null;
    editor?: Editor;
    editMode?: unknown;
    onMarkdownScroll(): void;
    getMode(): 'source';
}

/** The parts of Obsidian's internal editor this file uses. */
interface BorrowedEditor extends Component {
    owner: EditorOwner;
    editor: Editor & { cm: EditorView };
    containerEl: HTMLElement;
    set(value: string, clear?: boolean): void;
    buildLocalExtensions(): Extension[];
    onUpdate(update: ViewUpdate, changed: boolean): void;
    destroy(): void;
}

type BorrowedEditorClass = new (app: App, container: HTMLElement, owner: EditorOwner) => BorrowedEditor;

interface EmbedRegistry {
    embedByExtension: Record<string, ((context: { app: App; containerEl: HTMLElement; state: object }, file: TFile | null, subpath: string) => EmbedView) | undefined>;
}

interface EmbedView {
    editable: boolean;
    editMode?: object;
    load(): void;
    unload(): void;
    showEditor(): void;
}

let borrowed: BorrowedEditorClass | null | undefined;

/** The editor class behind Obsidian's embeds, found once by making a throwaway embed. */
function editorClass(app: App): BorrowedEditorClass | null {
    if (borrowed !== undefined) return borrowed;
    borrowed = null;
    try {
        const registry = (app as unknown as { embedRegistry?: EmbedRegistry }).embedRegistry;
        const markdown = registry?.embedByExtension.md;
        if (typeof markdown !== 'function') return null;
        const embed = markdown({ app, containerEl: createDiv(), state: {} }, null, '');
        embed.load();
        embed.editable = true;
        embed.showEditor();
        const editMode = embed.editMode;
        embed.unload();
        if (!editMode) return null;
        const found: unknown = (Object.getPrototypeOf(Object.getPrototypeOf(editMode)) as { constructor?: unknown } | null)?.constructor;
        if (typeof found !== 'function') return null;
        const prototype = (found as { prototype: Partial<BorrowedEditor> }).prototype;
        // The methods this file relies on, checked so a change inside
        // Obsidian falls back to the text box instead of a broken editor.
        if (typeof prototype.set !== 'function' || typeof prototype.buildLocalExtensions !== 'function' || typeof prototype.onUpdate !== 'function') return null;
        borrowed = found as BorrowedEditorClass;
    } catch (error) {
        console.warn('Sidebar Highlights: Obsidian\'s editor is not available for task notes; using a text box.', error);
    }
    return borrowed;
}

export interface NotesEditorOptions {
    value: string;
    /** The note the task lives in, so links resolve and suggest from there. */
    sourcePath: string;
    placeholder: string;
    cls: string;
    /** ⌘↵ (`submit`) or Escape (`escape`): done with the notes. */
    onDone(key: 'submit' | 'escape'): void;
    /** Focus left the editor. */
    onBlur?(): void;
    /** The text changed. */
    onChange?(value: string): void;
    /** Keys taken before the editor's own; `run` returns whether it handled the key. */
    keys?: Array<{ key: string; run(editor: NotesEditor): boolean }>;
}

export interface NotesEditor {
    /** The editor's element, under the parent it was made in. */
    readonly el: HTMLElement;
    readonly value: string;
    setValue(value: string): void;
    hasFocus(): boolean;
    focus(at?: 'start' | 'end'): void;
    /** Whether the cursor is on the first line. */
    onFirstLine(): boolean;
    destroy(): void;
}

/** Obsidian's editor in `parent`, or null when it can't be borrowed. */
export function createNotesEditor(app: App, parent: HTMLElement, options: NotesEditorOptions): NotesEditor | null {
    const Base = editorClass(app);
    if (!Base) return null;

    const file = app.vault.getFileByPath(options.sourcePath);
    const owner: EditorOwner = {
        app,
        file,
        onMarkdownScroll: () => {},
        getMode: () => 'source'
    };
    // The editor the workspace had before this one took focus, given back
    // when focus leaves, unless something else has taken over by then.
    let previous: unknown = null;
    let destroyed = false;
    // The text set at the start isn't a change.
    let ready = false;
    let handle: NotesEditor | null = null;
    // While the notes have focus, keys go to Obsidian's hotkeys as they do
    // in a note, ahead of the shortcuts the view around them claims (⌘B,
    // ⌘I, ⌘K and the rest). ⌘↵ and Escape finish the notes. A suggestion
    // list opens a scope over this one, so Escape closes the list first.
    const scope = new Scope(app.scope);
    let scoped = false;
    scope.register([], 'Escape', () => {
        options.onDone('escape');
        return false;
    });
    scope.register(['Mod'], 'Enter', () => {
        options.onDone('submit');
        return false;
    });

    const takeFocus = () => {
        const workspace = app.workspace;
        if (workspace.activeEditor !== (owner as unknown)) previous = workspace.activeEditor;
        // Hotkeys and editor commands (bold, toggle checkbox, other
        // plugins' commands) act on the workspace's active editor.
        workspace.activeEditor = owner as unknown as typeof workspace.activeEditor;
        // On top of whatever scope the view's leaf pushed as it activated.
        if (scoped) app.keymap.popScope(scope);
        app.keymap.pushScope(scope);
        scoped = true;
        if (Platform.isMobile) mobileToolbar(app)?.update();
    };
    const giveBack = () => {
        const workspace = app.workspace;
        if (scoped) app.keymap.popScope(scope);
        scoped = false;
        if (workspace.activeEditor === (owner as unknown)) {
            // The workspace won't hold a note's view here: null hands back
            // to the active note, which is what it falls back to.
            workspace.activeEditor = (previous instanceof MarkdownView ? null : previous) as typeof workspace.activeEditor;
        }
        previous = null;
        if (Platform.isMobile) mobileToolbar(app)?.update();
    };

    class NotesMarkdownEditor extends Base {
        /** A note's editor pads its end to scroll past it; notes fit their text. */
        updateBottomPadding(): void {}

        onUpdate(update: ViewUpdate, changed: boolean): void {
            super.onUpdate(update, changed);
            if (changed && ready && !destroyed) options.onChange?.(this.editor.getValue());
        }

        buildLocalExtensions(): Extension[] {
            const extensions = super.buildLocalExtensions();
            extensions.push(placeholder(options.placeholder));
            extensions.push(EditorView.domEventHandlers({
                focus: () => {
                    takeFocus();
                    // Obsidian sets the active editor again as the leaf
                    // activates, after this runs.
                    window.setTimeout(() => {
                        if (!destroyed && this.editor.cm.hasFocus) takeFocus();
                    });
                },
                blur: () => {
                    if (destroyed) return;
                    giveBack();
                    options.onBlur?.();
                }
            }));
            const keys = (options.keys ?? []).map(binding => ({ key: binding.key, run: () => (handle ? binding.run(handle) : false) }));
            if (keys.length > 0) extensions.push(Prec.highest(keymap.of(keys)));
            return extensions;
        }
    }

    const container = parent.createDiv({ cls: options.cls });
    const editor = new NotesMarkdownEditor(app, container, owner);
    owner.editMode = editor;
    owner.editor = editor.editor;
    editor.load();
    editor.set(options.value, true);
    ready = true;
    const cm = editor.editor.cm;

    handle = {
        el: container,
        get value() {
            return cm.state.doc.toString();
        },
        setValue: (value) => {
            cm.dispatch({ changes: { from: 0, to: cm.state.doc.length, insert: value } });
        },
        hasFocus: () => cm.hasFocus,
        focus: (at) => {
            if (at) {
                const position = at === 'start' ? 0 : cm.state.doc.length;
                cm.dispatch({ selection: { anchor: position } });
            }
            cm.focus();
        },
        onFirstLine: () => cm.state.doc.lineAt(cm.state.selection.main.head).number === 1,
        destroy: () => {
            if (destroyed) return;
            destroyed = true;
            giveBack();
            editor.unload();
            editor.destroy();
            container.remove();
        }
    };
    return handle;
}

/** The toolbar Obsidian shows above the keyboard on phones and tablets. */
function mobileToolbar(app: App): { update(): void } | undefined {
    const toolbar = (app as unknown as { mobileToolbar?: { update?: unknown } }).mobileToolbar;
    return toolbar && typeof toolbar.update === 'function' ? (toolbar as { update(): void }) : undefined;
}
