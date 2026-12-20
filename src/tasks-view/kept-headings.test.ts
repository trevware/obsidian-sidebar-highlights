import { buildGroups, DEFAULT_DISPLAY } from './task-views';
import type { GroupLabels, NoteInfo } from './task-views';
import { forgetHeading, keepHeading, keptIn, renamedKeptHeading, renamedKeptNote } from './kept-headings';
import type { Task } from '../../main';

const labels: GroupLabels = {
    overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', noDate: 'No date', noPriority: 'No priority',
    priority: level => `Priority ${level}`, weekOf: date => `Week of ${date}`
};

function task(overrides: Partial<Task>): Task {
    return { id: 'x', text: 'Task', completed: false, status: 'todo', flagged: false, filePath: 'Plans.md', lineNumber: 0, context: [], indentLevel: 0, ...overrides };
}

describe('headings kept while empty', () => {
    it('remembers a heading once per note, whatever its case', () => {
        const kept = keepHeading(keepHeading({}, 'Plans.md', 'Venue'), 'Plans.md', 'venue');
        expect(kept).toEqual({ 'Plans.md': ['venue'] });
        expect(keepHeading(kept, 'Other.md', 'Venue')).toEqual({ 'Plans.md': ['venue'], 'Other.md': ['Venue'] });
    });

    it('follows a heading renamed from the tab, and forgets one deleted', () => {
        const kept = { 'Plans.md': ['Venue', 'Food'] };
        expect(renamedKeptHeading(kept, 'Plans.md', 'Venue', 'Location')).toEqual({ 'Plans.md': ['Location', 'Food'] });
        expect(renamedKeptHeading(kept, 'Plans.md', 'Music', 'Band')).toBeNull();
        expect(forgetHeading(kept, 'Plans.md', 'food')).toEqual({ 'Plans.md': ['Venue'] });
        expect(forgetHeading({ 'Plans.md': ['Venue'] }, 'Plans.md', 'Venue')).toEqual({});
        expect(forgetHeading(kept, 'Plans.md', 'Music')).toBeNull();
    });

    it('follows a note that moves, and drops it when it goes', () => {
        const kept = { 'Plans.md': ['Venue'] };
        expect(renamedKeptNote(kept, 'Plans.md', 'Archive/Plans.md')).toEqual({ 'Archive/Plans.md': ['Venue'] });
        expect(renamedKeptNote(kept, 'Other.md', 'Elsewhere.md')).toBeNull();
        expect(renamedKeptNote(kept, 'Plans.md', null)).toEqual({});
    });

    it('finds the remembered headings still in the note', () => {
        const headings = [
            { line: 0, level: 1, title: 'Plans' },
            { line: 4, level: 2, title: 'Venue' },
            { line: 9, level: 2, title: 'Food' }
        ];
        expect(keptIn(['venue', 'Music'], headings)).toEqual([{ line: 4, level: 2, title: 'Venue' }]);
        expect(keptIn(undefined, headings)).toEqual([]);
    });

    it('shows a kept heading with no tasks in its place among the note\'s headings', () => {
        const ref = { kind: 'note' as const, path: 'Plans.md' };
        const tasks = [
            task({ text: 'Loose', lineNumber: 2 }),
            task({ text: 'Book DJ', lineNumber: 12, section: 'Music', sectionLine: 11 })
        ];
        const info: NoteInfo = {
            basename: path => path.replace(/\.md$/, ''),
            folder: () => '',
            mtime: () => 0,
            keptHeadings: () => [{ line: 4, level: 2, title: 'Venue' }, { line: 11, level: 2, title: 'Music' }]
        };
        const groups = buildGroups(tasks, ref, '2026-10-25', DEFAULT_DISPLAY, labels, info);
        expect(groups.map(g => [g.title, g.count])).toEqual([['', 1], ['Venue', 0], ['Music', 1]]);
        expect(groups[1].add).toEqual({ path: 'Plans.md', heading: 'Venue', headingLine: 4 });
    });

    it('shows nothing extra outside a note\'s heading groups', () => {
        const ref = { kind: 'smart' as const, id: 'anytime' as const };
        const info: NoteInfo = { basename: p => p, folder: () => '', mtime: () => 0, keptHeadings: () => [{ line: 4, level: 2, title: 'Venue' }] };
        const groups = buildGroups([task({ text: 'Loose', lineNumber: 2 })], ref, '2026-10-25', DEFAULT_DISPLAY, labels, info);
        expect(groups.map(g => g.count)).toEqual([1]);
    });
});
