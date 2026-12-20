import { findTags, tagsIn } from './tags';

describe('tags in text', () => {
    it('reads a tag after a space or at the start, as Obsidian does', () => {
        expect(tagsIn('#errands Buy milk #home/kitchen')).toEqual(['errands', 'home/kitchen']);
        expect(tagsIn('Read #读书 later')).toEqual(['读书']);
    });

    it('never reads a tag inside a web address', () => {
        expect(tagsIn('https://stitch.google.com/loop/#id=I0_1796730978391&_gfid=I0_1796730978391')).toEqual([]);
        expect(tagsIn('see https://example.com/docs#setup #work')).toEqual(['work']);
    });

    it('leaves a # inside a word, or a number, as words', () => {
        expect(tagsIn('C# and issue#12 and #123')).toEqual([]);
        expect(tagsIn('#2026-plans')).toEqual(['2026-plans']);
    });

    it('says where each tag is, from its #', () => {
        expect(findTags('a #b c')).toEqual([{ index: 2, length: 2, name: 'b' }]);
    });
});
