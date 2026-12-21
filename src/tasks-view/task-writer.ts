import { App, TFile } from 'obsidian';
import type { Task } from '../../main';
import { addNotes, contextRange, insertionLine, locateTaskLine, notesLines, subtaskLines, taskBlockEnd } from './task-line';
import { addUnderNewHeading, moveHeading, moveTasks, takeTasks } from './task-move';
import type { HeadingRef, HeadingTarget, MovePlan, MoveTarget } from './task-move';
import type { HeadingEdit } from './heading-edit';

/** One line the Tasks tab changed, kept so the change can be undone. */
export interface LineChange {
    path: string;
    line: number;
    before: string;
    after: string;
}

/** What a move did: the change to undo it, and where the tasks went. */
export interface MoveResult {
    change: RangeChange;
    /** Where each line of the note went, by its old line number. */
    lineMap: Map<number, number>;
    /** The new line of each moved task. */
    landed: number[];
}

/** What a move into another note did, across every note it touched. */
export interface NoteMoveResult {
    /** Each note's change, in the order made; undone in reverse. */
    changes: RangeChange[];
    /** Where each line of every note touched went, by note and old line number. */
    lineMaps: Map<string, Map<number, number>>;
    /** The lines in the destination the moved tasks landed on. */
    landed: number[];
}

/** A run of lines replaced in a note, kept so it can be put back. */
export interface RangeChange {
    path: string;
    start: number;
    before: string[];
    after: string[];
}

/** A task's lines taken out of a note, kept so they can be put back. */
export interface RemovedBlock {
    path: string;
    start: number;
    lines: string[];
}

/** A stretch of text on one line to swap for another, found by what it reads now. */
export interface TextSpan {
    line: number;
    start: number;
    end: number;
    before: string;
    after: string;
}

export interface WriteResult {
    changes: LineChange[];
    /** Tasks whose line could not be found again, because the note changed under them. */
    missed: Task[];
}

/**
 * Every write the Tasks tab makes to a note.
 *
 * Writes go through `Vault.process`, one call per note however many tasks in
 * it change, so a bulk edit is one atomic write per file. Each line is found
 * again inside the write by its recorded line number and exact text, and a
 * task that can no longer be found is skipped and reported rather than
 * guessed at.
 */
export class TaskWriter {
    constructor(private app: App) {}

    private file(path: string): TFile | null {
        const file = this.app.vault.getAbstractFileByPath(path);
        return file instanceof TFile ? file : null;
    }

    async apply(tasks: readonly Task[], transform: (line: string, task: Task) => string | null): Promise<WriteResult> {
        const byFile = new Map<string, Task[]>();
        for (const task of tasks) {
            const list = byFile.get(task.filePath);
            if (list) list.push(task);
            else byFile.set(task.filePath, [task]);
        }

        const changes: LineChange[] = [];
        const missed: Task[] = [];

        for (const [path, list] of byFile) {
            const file = this.file(path);
            if (!file) {
                missed.push(...list);
                continue;
            }

            await this.app.vault.process(file, (data) => {
                const lines = data.split('\n');
                for (const task of list) {
                    const index = locateTaskLine(lines, task.lineNumber, task.text);
                    if (index === -1) {
                        missed.push(task);
                        continue;
                    }
                    const next = transform(lines[index], task);
                    if (next === null || next === lines[index]) continue;
                    changes.push({ path, line: index, before: lines[index], after: next });
                    lines[index] = next;
                }
                return lines.join('\n');
            });
        }

        return { changes, missed };
    }

    /** Put changed lines back, finding each by the text it was changed to. */
    async undo(changes: readonly LineChange[]): Promise<number> {
        const byFile = new Map<string, LineChange[]>();
        for (const change of changes) {
            const list = byFile.get(change.path);
            if (list) list.push(change);
            else byFile.set(change.path, [change]);
        }

        let restored = 0;
        for (const [path, list] of byFile) {
            const file = this.file(path);
            if (!file) continue;
            await this.app.vault.process(file, (data) => {
                const lines = data.split('\n');
                for (const change of list) {
                    let index = lines[change.line] === change.after ? change.line : -1;
                    if (index === -1) {
                        let best = Infinity;
                        lines.forEach((line, i) => {
                            if (line === change.after && Math.abs(i - change.line) < best) {
                                best = Math.abs(i - change.line);
                                index = i;
                            }
                        });
                    }
                    if (index === -1) continue;
                    lines[index] = change.before;
                    restored++;
                }
                return lines.join('\n');
            });
        }
        return restored;
    }

    /**
     * Add lines to a note at the end of a heading's section, or at the end of
     * the note, with any notes written under the first. Returns where they
     * went and every line written, or null when the note is missing.
     */
    async insert(path: string, heading: string | undefined, newLines: readonly string[], headingLine?: number, notes?: string): Promise<{ at: number; lines: string[] } | null> {
        const file = this.file(path);
        if (!file || newLines.length === 0) return null;

        let placed: { at: number; lines: string[] } | null = null;
        await this.app.vault.process(file, (data) => {
            const lines = data.length === 0 ? [] : data.split('\n');
            const at = insertionLine(lines, heading, headingLine);
            lines.splice(at, 0, ...newLines);
            const written = [...newLines];
            if (notes) written.splice(1, 0, ...addNotes(lines, at, notes));
            placed = { at, lines: written };
            return lines.join('\n');
        });
        return placed;
    }

    /**
     * Add lines as subtasks of a task, after its notes and its last subtask,
     * with any notes written under the first. Returns where they went and the
     * lines as written, or null when the note or the task is gone.
     */
    async insertUnder(path: string, parent: { line: number; text: string }, newLines: readonly string[], notes?: string): Promise<{ at: number; lines: string[] } | null> {
        const file = this.file(path);
        if (!file || newLines.length === 0) return null;

        let placed: { at: number; lines: string[] } | null = null;
        await this.app.vault.process(file, (data) => {
            const lines = data.split('\n');
            const index = locateTaskLine(lines, parent.line, parent.text);
            const subtasks = index === -1 ? null : subtaskLines(lines, index, newLines);
            if (!subtasks) return data;
            lines.splice(subtasks.at, 0, ...subtasks.lines);
            if (notes) subtasks.lines.splice(1, 0, ...addNotes(lines, subtasks.at, notes));
            placed = subtasks;
            return lines.join('\n');
        });
        return placed;
    }

    /** Remove lines this tab just added, for undoing a quick add. */
    async remove(path: string, at: number, removeLines: readonly string[]): Promise<void> {
        const file = this.file(path);
        if (!file) return;
        await this.app.vault.process(file, (data) => {
            const lines = data.split('\n');
            const matchesAt = (start: number) => removeLines.every((line, i) => lines[start + i] === line);
            const start = matchesAt(at) ? at : lines.findIndex((_line, i) => matchesAt(i));
            if (start === -1) return data;
            lines.splice(start, removeLines.length);
            return lines.join('\n');
        });
    }

    /**
     * Deletes tasks from their notes: each task line with its indented notes
     * and subtasks. One write per note; a task inside another deleted task's
     * block goes with its parent.
     */
    async removeTasks(tasks: readonly Task[]): Promise<{ removed: RemovedBlock[]; missed: Task[] }> {
        const byFile = new Map<string, Task[]>();
        for (const task of tasks) {
            const list = byFile.get(task.filePath);
            if (list) list.push(task);
            else byFile.set(task.filePath, [task]);
        }

        const removed: RemovedBlock[] = [];
        const missed: Task[] = [];
        for (const [path, list] of byFile) {
            const file = this.file(path);
            if (!file) {
                missed.push(...list);
                continue;
            }
            await this.app.vault.process(file, (data) => {
                const lines = data.split('\n');
                const ranges: Array<[number, number]> = [];
                for (const task of list) {
                    const index = locateTaskLine(lines, task.lineNumber, task.text);
                    if (index === -1) {
                        missed.push(task);
                        continue;
                    }
                    ranges.push([index, taskBlockEnd(lines, index)]);
                }
                // Outermost first, so a child inside its parent's block is skipped.
                ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
                const kept: Array<[number, number]> = [];
                for (const range of ranges) {
                    const last = kept[kept.length - 1];
                    if (last && range[0] < last[1]) continue;
                    kept.push(range);
                }
                // Bottom up, so earlier line numbers stay true while splicing.
                for (const [start, end] of [...kept].reverse()) {
                    removed.push({ path, start, lines: lines.slice(start, end) });
                    lines.splice(start, end - start);
                }
                return lines.join('\n');
            });
        }
        return { removed, missed };
    }

    /** Puts deleted blocks back where they were, top down. */
    async restoreBlocks(blocks: readonly RemovedBlock[]): Promise<void> {
        const byFile = new Map<string, RemovedBlock[]>();
        for (const block of blocks) {
            const list = byFile.get(block.path);
            if (list) list.push(block);
            else byFile.set(block.path, [block]);
        }
        for (const [path, list] of byFile) {
            const file = this.file(path);
            if (!file) continue;
            await this.app.vault.process(file, (data) => {
                const lines = data.split('\n');
                for (const block of [...list].sort((a, b) => a.start - b.start)) {
                    lines.splice(Math.min(block.start, lines.length), 0, ...block.lines);
                }
                return lines.join('\n');
            });
        }
    }

    /**
     * Replaces the notes under a task with some Markdown, indented under the
     * task line. Returns the change for undo, or null when the task is gone
     * or nothing changed.
     */
    async setNotes(task: Task, markdown: string): Promise<RangeChange | null> {
        const file = this.file(task.filePath);
        if (!file) return null;
        let change: RangeChange | null = null;
        await this.app.vault.process(file, (data) => {
            const lines = data.split('\n');
            const index = locateTaskLine(lines, task.lineNumber, task.text);
            if (index === -1) return data;
            const [start, end] = contextRange(lines, index);
            const before = lines.slice(start, end);
            const after = notesLines(lines, index, markdown);
            if (before.join('\n') === after.join('\n')) return data;
            lines.splice(start, end - start, ...after);
            change = { path: task.filePath, start, before, after };
            return lines.join('\n');
        });
        return change;
    }

    /**
     * Moves tasks, with their notes and subtasks, within the one note they
     * share. Returns null when the note is gone or nothing moved.
     */
    async moveTasks(path: string, tasks: readonly Task[], target: MoveTarget): Promise<MoveResult | null> {
        const file = this.file(path);
        if (!file) return null;
        let result: MoveResult | null = null;
        await this.app.vault.process(file, (data) => {
            const plan = moveTasks(data.split('\n'), tasks.map(task => ({ line: task.lineNumber, text: task.text })), target);
            if (!plan) return data;
            result = { change: { path, ...plan.change }, lineMap: plan.lineMap, landed: plan.landed };
            return plan.lines.join('\n');
        });
        return result;
    }

    /**
     * Moves tasks, with their notes and subtasks, into another note: out of
     * each note they're in, then into the destination in one write. Tasks
     * already in the destination move within it. When any task can't be
     * found, or there's nothing to do, every note is put back and it
     * returns null.
     */
    async moveToNote(tasks: readonly Task[], path: string, target: MoveTarget): Promise<NoteMoveResult | null> {
        const destination = this.file(path);
        if (!destination) return null;
        const bySource = new Map<string, Task[]>();
        for (const task of tasks) {
            if (task.filePath === path) continue;
            bySource.set(task.filePath, [...(bySource.get(task.filePath) ?? []), task]);
        }

        const taken: RangeChange[] = [];
        const lineMaps = new Map<string, Map<number, number>>();
        const incoming: string[][] = [];
        const putBack = async () => {
            for (const change of [...taken].reverse()) await this.undoRange(change);
        };
        for (const [source, list] of bySource) {
            const file = this.file(source);
            let took = false;
            if (file) {
                await this.app.vault.process(file, (data) => {
                    const result = takeTasks(data.split('\n'), list.map(task => ({ line: task.lineNumber, text: task.text })));
                    if (!result) return data;
                    took = true;
                    incoming.push(...result.blocks);
                    taken.push({ path: source, ...result.change });
                    lineMaps.set(source, result.lineMap);
                    return result.lines.join('\n');
                });
            }
            if (!took) {
                await putBack();
                return null;
            }
        }

        const local = tasks.filter(task => task.filePath === path).map(task => ({ line: task.lineNumber, text: task.text }));
        let placed = null as MovePlan | null;
        try {
            await this.app.vault.process(destination, (data) => {
                placed = moveTasks(data.split('\n'), local, target, incoming);
                return placed ? placed.lines.join('\n') : data;
            });
        } catch (error) {
            await putBack();
            throw error;
        }
        if (!placed) {
            await putBack();
            return null;
        }
        lineMaps.set(path, placed.lineMap);
        return { changes: [...taken, { path, ...placed.change }], lineMaps, landed: placed.landed };
    }

    /**
     * Moves a heading, with everything under it, above another heading or to
     * the bottom of its note. Returns null when the note is gone or nothing
     * moved.
     */
    async moveHeading(path: string, heading: HeadingRef, target: HeadingTarget): Promise<MoveResult | null> {
        const file = this.file(path);
        if (!file) return null;
        let result: MoveResult | null = null;
        await this.app.vault.process(file, (data) => {
            const plan = moveHeading(data.split('\n'), heading, target);
            if (!plan) return data;
            result = { change: { path, ...plan.change }, lineMap: plan.lineMap, landed: plan.landed };
            return plan.lines.join('\n');
        });
        return result;
    }

    /**
     * Adds lines under a new heading at the top or bottom of a note, or under
     * the heading of that name when the note has one by now, with any notes
     * written under the first. Returns the run
     * of lines added (for undo) and the line of the first new one, or null
     * when the note is missing.
     */
    async insertUnderNewHeading(path: string, heading: string, level: number, where: 'top' | 'bottom', newLines: readonly string[], notes?: string): Promise<{ at: number; added: string[]; first: number } | null> {
        const file = this.file(path);
        if (!file || newLines.length === 0) return null;
        let placed: { at: number; added: string[]; first: number } | null = null;
        await this.app.vault.process(file, (data) => {
            const result = addUnderNewHeading(data.length === 0 ? [] : data.split('\n'), heading, level, where, newLines);
            if (notes) result.added.splice(result.first - result.at + 1, 0, ...addNotes(result.lines, result.first, notes));
            placed = { at: result.at, added: result.added, first: result.first };
            return result.lines.join('\n');
        });
        return placed;
    }

    /**
     * Adds a heading with nothing under it, at the top or bottom of the note.
     * When the note has a heading by that name already, nothing is written
     * and `added` is empty. Null when the note is gone.
     */
    async addHeading(path: string, heading: string, level: number, where: 'top' | 'bottom'): Promise<{ at: number; added: string[] } | null> {
        const file = this.file(path);
        if (!file) return null;
        let placed: { at: number; added: string[] } | null = null;
        await this.app.vault.process(file, (data) => {
            const result = addUnderNewHeading(data.length === 0 ? [] : data.split('\n'), heading, level, where, []);
            placed = { at: result.at, added: result.added };
            return result.added.length === 0 ? data : result.lines.join('\n');
        });
        return placed;
    }

    /**
     * Makes one heading edit in a note: a rename, a new level, or lines taken
     * out. Returns the change for undo and where each line went, or null when
     * the note is gone or nothing changed.
     */
    async editHeading(path: string, edit: (lines: string[]) => HeadingEdit | null): Promise<MoveResult | null> {
        const file = this.file(path);
        if (!file) return null;
        let result: MoveResult | null = null;
        await this.app.vault.process(file, (data) => {
            const lines = data.split('\n');
            const plan = edit(lines);
            if (!plan) return data;
            const { start, before, after } = plan.change;
            const lineMap = new Map<number, number>();
            lines.forEach((_line, i) => {
                if (i < start) lineMap.set(i, i);
                else if (i >= start + before.length) lineMap.set(i, i - before.length + after.length);
            });
            result = { change: { path, ...plan.change }, lineMap, landed: [] };
            return plan.lines.join('\n');
        });
        return result;
    }

    /**
     * Swaps stretches of text on lines, such as links. A stretch that no
     * longer reads as expected is left alone. Returns the changed lines, for
     * undo, and how many stretches were swapped.
     */
    async replaceSpans(path: string, spans: readonly TextSpan[]): Promise<{ changes: LineChange[]; count: number }> {
        const file = this.file(path);
        const changes: LineChange[] = [];
        let count = 0;
        if (!file || spans.length === 0) return { changes, count };
        await this.app.vault.process(file, (data) => {
            const lines = data.split('\n');
            const byLine = new Map<number, TextSpan[]>();
            for (const span of spans) byLine.set(span.line, [...(byLine.get(span.line) ?? []), span]);
            for (const [index, list] of byLine) {
                const before = lines[index];
                if (before === undefined) continue;
                let after = before;
                // Right to left, so earlier columns stay true.
                for (const span of [...list].sort((a, b) => b.start - a.start)) {
                    if (after.slice(span.start, span.end) !== span.before) continue;
                    after = after.slice(0, span.start) + span.after + after.slice(span.end);
                    count++;
                }
                if (after === before) continue;
                lines[index] = after;
                changes.push({ path, line: index, before, after });
            }
            return lines.join('\n');
        });
        return { changes, count };
    }

    /** Puts a replaced run of lines back, finding it by what it was changed to. */
    async undoRange(change: RangeChange): Promise<void> {
        const file = this.file(change.path);
        if (!file) return;
        await this.app.vault.process(file, (data) => {
            const lines = data.split('\n');
            const matchesAt = (start: number) => change.after.every((line, i) => lines[start + i] === line);
            let start = matchesAt(change.start) ? change.start : -1;
            if (start === -1 && change.after.length > 0) start = lines.findIndex((_line, i) => matchesAt(i));
            if (start === -1) start = Math.min(change.start, lines.length);
            lines.splice(start, change.after.length, ...change.before);
            return lines.join('\n');
        });
    }
}
