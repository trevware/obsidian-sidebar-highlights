import { bareUrl, TaskRenderer } from './task-renderer';
import type { Task } from '../../main';
import type HighlightCommentsPlugin from '../../main';

// Obsidian's element helpers, as the renderer uses them.
type Info = { cls?: string; text?: string; attr?: Record<string, string> } | undefined;
const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
proto.createEl = function (this: HTMLElement, tag: string, info?: Info) {
    const el = document.createElement(tag);
    if (info?.cls) el.className = info.cls;
    if (info?.text != null) el.textContent = info.text;
    for (const [k, v] of Object.entries(info?.attr ?? {})) el.setAttribute(k, v);
    this.appendChild(el);
    return el;
};
proto.createSpan = function (this: HTMLElement, info?: Info) {
    return (this as unknown as { createEl: (t: string, i?: Info) => HTMLElement }).createEl('span', info);
};
proto.empty = function (this: HTMLElement) {
    this.replaceChildren();
};
proto.appendText = function (this: HTMLElement, text: string) {
    this.appendChild(document.createTextNode(text));
};
proto.addClass = function (this: HTMLElement, cls: string) {
    this.classList.add(cls);
};

const renderer = new TaskRenderer({ settings: { hideTasksPluginMetadata: true } } as unknown as HighlightCommentsPlugin);

function render(text: string): HTMLElement {
    const el = document.createElement('div');
    const task = { id: 'x', text, completed: false, status: 'todo', flagged: false, filePath: 'Inbox.md', lineNumber: 0, context: [], indentLevel: 0 } as Task;
    renderer.renderTaskText(el, task);
    return el;
}

describe('a task name with a web address in it', () => {
    const url = 'https://stitch.google.com/loop/#id=I0_1796730978391&_gfid=I0_1796730978391';

    it('shows the address as a link, with no tag pulled out of it', () => {
        const el = render(url);
        expect(el.querySelectorAll('.cm-hashtag')).toHaveLength(0);
        const link = el.querySelector('a');
        expect(link?.getAttribute('href')).toBe(url);
        expect(link?.textContent).toBe(url);
        expect(el.textContent).toBe(url);
    });

    it('keeps the words and tags around the address', () => {
        const el = render('Look at https://example.com/a_b_c#d, then #design');
        expect([...el.querySelectorAll('.cm-hashtag-end')].map(tag => tag.textContent)).toEqual(['design']);
        expect(el.querySelector('a')?.getAttribute('href')).toBe('https://example.com/a_b_c#d');
        expect(el.querySelector('em')).toBeNull();
        expect(el.textContent).toBe('Look at https://example.com/a_b_c#d, then #design');
    });

    it('leaves a Markdown link as it was', () => {
        const el = render('[Docs](https://example.com/#top)');
        const link = el.querySelector('a');
        expect(link?.textContent).toBe('Docs');
        expect(link?.getAttribute('href')).toBe('https://example.com/#top');
    });
});

describe('where a bare web address ends', () => {
    it('leaves out the punctuation that ends the sentence', () => {
        expect(bareUrl('https://example.com/page.')).toBe('https://example.com/page');
        expect(bareUrl('https://example.com/?q=1,')).toBe('https://example.com/?q=1');
    });

    it('keeps brackets that belong to the address, and drops one that closes the sentence', () => {
        expect(bareUrl('https://en.wikipedia.org/wiki/Foo_(bar)')).toBe('https://en.wikipedia.org/wiki/Foo_(bar)');
        expect(bareUrl('https://example.com/docs).')).toBe('https://example.com/docs');
    });

    it('reads a sync marker link as the link it is', () => {
        const el = render('Get each CSM\'s OK #followup [↗](https://app.todoist.com/app/task/6hQHQWRr4F2fw7fp)');
        expect(el.querySelector('a')?.textContent).toBe('↗');
        expect([...el.querySelectorAll('.cm-hashtag-end')].map(tag => tag.textContent)).toEqual(['followup']);
    });
});
