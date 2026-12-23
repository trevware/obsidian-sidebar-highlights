import { createCommentHighlight, offsetToCursorPosition } from './comment-highlight';

describe('comment highlight creation', () => {
    it('uses an empty inline footnote when the inline style is requested', () => {
        expect(createCommentHighlight('source', 'inline')).toEqual({
            replacement: '==source==^[]',
            cursorOffset: 12,
            commentStyle: 'inline'
        });
    });

    it('leaves the cursor after the highlight when the standard style is requested', () => {
        expect(createCommentHighlight('source', 'standard')).toEqual({
            replacement: '==source==',
            cursorOffset: 10,
            commentStyle: 'standard'
        });
    });

    it('calculates the standard-footnote cursor position for a multiline selection', () => {
        expect(createCommentHighlight('first\nsecond', 'standard')).toEqual({
            replacement: '==first\nsecond==',
            cursorOffset: 16,
            commentStyle: 'standard'
        });
    });
});

describe('offsetToCursorPosition', () => {
    it('computes single-line inline comment cursor position inside brackets', () => {
        expect(offsetToCursorPosition({ line: 2, ch: 5 }, '==source==^[]', 12)).toEqual({
            line: 2,
            ch: 17
        });
    });

    it('computes multiline inline comment cursor position inside brackets', () => {
        expect(offsetToCursorPosition({ line: 2, ch: 5 }, '==first\nsecond==^[]', 18)).toEqual({
            line: 3,
            ch: 10
        });
    });

    it('computes multiline standard comment cursor position after closing highlight', () => {
        expect(offsetToCursorPosition({ line: 2, ch: 5 }, '==first\nsecond==', 16)).toEqual({
            line: 3,
            ch: 8
        });
    });
});
