/**
 * Headings made with New heading in the Tasks tab, kept in the list while
 * they have no tasks, the way Things keeps an empty heading in a project.
 * A note's other empty headings stay out of the list. Remembered by note
 * path and heading name, in the plugin's settings.
 *
 * Kept free of Obsidian imports so it can be unit tested directly.
 */

import type { NoteHeading } from './task-move';

/** Kept headings' names, by the path of their note. */
export type KeptHeadings = Record<string, string[]>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Remembers a heading, once per note whatever its case. */
export function keepHeading(kept: Readonly<KeptHeadings>, path: string, title: string): KeptHeadings {
    const names = (kept[path] ?? []).filter(name => !same(name, title));
    return { ...kept, [path]: [...names, title.trim()] };
}

/** After a heading was renamed in the tab, or null when it wasn't kept. */
export function renamedKeptHeading(kept: Readonly<KeptHeadings>, path: string, from: string, to: string): KeptHeadings | null {
    const names = kept[path];
    if (!names?.some(name => same(name, from))) return null;
    return { ...kept, [path]: names.map(name => (same(name, from) ? to.trim() : name)) };
}

/** After a heading was deleted in the tab, or null when it wasn't kept. */
export function forgetHeading(kept: Readonly<KeptHeadings>, path: string, title: string): KeptHeadings | null {
    const names = kept[path];
    if (!names?.some(name => same(name, title))) return null;
    const left = names.filter(name => !same(name, title));
    const next = { ...kept };
    if (left.length > 0) next[path] = left;
    else delete next[path];
    return next;
}

/** After a note moved (`to` a path) or was deleted (`to` null), or null when it had none kept. */
export function renamedKeptNote(kept: Readonly<KeptHeadings>, from: string, to: string | null): KeptHeadings | null {
    if (!(from in kept)) return null;
    const next: KeptHeadings = {};
    for (const [path, names] of Object.entries(kept)) {
        if (path !== from) next[path] = names;
        else if (to !== null) next[to] = names;
    }
    return next;
}

/** The note's headings that are kept. */
export function keptIn(names: readonly string[] | undefined, headings: readonly NoteHeading[]): NoteHeading[] {
    if (!names || names.length === 0) return [];
    return headings.filter(heading => names.some(name => same(name, heading.title)));
}
