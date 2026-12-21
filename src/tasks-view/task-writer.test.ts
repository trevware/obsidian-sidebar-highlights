jest.mock('obsidian', () => ({ TFile: class TFile { constructor(public path: string) {} } }), { virtual: true });

import { TFile } from 'obsidian';
import type { App } from 'obsidian';
import type { Task } from '../../main';
import { TaskWriter } from './task-writer';

/** A vault of notes held in memory, written the way Obsidian's process writes. */
function vault(notes: Record<string, string>) {
    const files = new Map(Object.keys(notes).map(path => [path, new (TFile as unknown as new (path: string) => TFile)(path)]));
    const app = {
        vault: {
            getAbstractFileByPath: (path: string) => files.get(path) ?? null,
            process: async (file: TFile, edit: (data: string) => string) => {
                notes[file.path] = edit(notes[file.path]);
                return notes[file.path];
            }
        }
    } as unknown as App;
    return { app, notes };
}

const task = (notes: Record<string, string>, filePath: string, text: string): Task => {
    const lineNumber = notes[filePath].split('\n').findIndex(line => line.endsWith(` ${text}`));
    return { filePath, lineNumber, text } as Task;
};

describe('TaskWriter.moveToNote', () => {
    const start = () => vault({
        'Photographers.md': '# Photographers\n\n- [ ] Ask Sam for a quote\n- [ ] Compare portfolios\n    - [ ] Shortlist three\n\n## Booked\n- [ ] Pay the deposit\n',
        'Wedding.md': '# Wedding\n\n## Venue\n- [ ] Call the venue\n',
        'Inbox.md': '- [ ] Buy rings\n'
    });

    it('moves tasks from several notes into one, and undoes every note', async () => {
        const { app, notes } = start();
        const before = { ...notes };
        const writer = new TaskWriter(app);
        const result = await writer.moveToNote([task(notes, 'Photographers.md', 'Compare portfolios'), task(notes, 'Inbox.md', 'Buy rings')], 'Wedding.md', { kind: 'loose' });
        expect(notes['Wedding.md']).toBe('# Wedding\n\n- [ ] Compare portfolios\n    - [ ] Shortlist three\n- [ ] Buy rings\n\n## Venue\n- [ ] Call the venue\n');
        expect(notes['Photographers.md']).toBe('# Photographers\n\n- [ ] Ask Sam for a quote\n\n## Booked\n- [ ] Pay the deposit\n');
        expect(notes['Inbox.md']).toBe('');
        expect(result?.landed).toEqual([2, 4]);

        for (const change of [...(result?.changes ?? [])].reverse()) await writer.undoRange(change);
        expect(notes).toEqual(before);
    });

    it('puts every note back when a task can\'t be found', async () => {
        const { app, notes } = start();
        const before = { ...notes };
        const gone = { filePath: 'Inbox.md', lineNumber: 0, text: 'Not here' } as Task;
        const result = await new TaskWriter(app).moveToNote([task(notes, 'Photographers.md', 'Ask Sam for a quote'), gone], 'Wedding.md', { kind: 'loose' });
        expect(result).toBeNull();
        expect(notes).toEqual(before);
    });

    it('moves nothing into a note that\'s gone', async () => {
        const { app, notes } = start();
        const before = { ...notes };
        expect(await new TaskWriter(app).moveToNote([task(notes, 'Inbox.md', 'Buy rings')], 'Missing.md', { kind: 'loose' })).toBeNull();
        expect(notes).toEqual(before);
    });

    it('puts the tasks back when the heading they were headed for is gone', async () => {
        const { app, notes } = start();
        const before = { ...notes };
        const result = await new TaskWriter(app).moveToNote([task(notes, 'Inbox.md', 'Buy rings')], 'Wedding.md', { kind: 'heading', heading: 'Guests' });
        expect(result).toBeNull();
        expect(notes).toEqual(before);
    });
});
