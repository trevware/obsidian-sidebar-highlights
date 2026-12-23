export type CommentStyle = 'inline' | 'standard';

export interface CursorPosition {
    line: number;
    ch: number;
}

export interface CommentHighlight {
    replacement: string;
    cursorOffset: number;
    commentStyle: CommentStyle;
}

export function createCommentHighlight(selection: string, commentStyle: CommentStyle): CommentHighlight {
    const highlightedText = `==${selection}==`;

    if (commentStyle === 'inline') {
        const replacement = `${highlightedText}^[]`;
        return {
            replacement,
            cursorOffset: replacement.length - 1,
            commentStyle: 'inline'
        };
    }

    return {
        replacement: highlightedText,
        cursorOffset: highlightedText.length,
        commentStyle: 'standard'
    };
}

export function offsetToCursorPosition(from: CursorPosition, text: string, offset: number): CursorPosition {
    const beforeCursor = text.slice(0, offset);
    const lines = beforeCursor.split('\n');
    if (lines.length === 1) {
        return { line: from.line, ch: from.ch + lines[0].length };
    }
    return {
        line: from.line + lines.length - 1,
        ch: lines[lines.length - 1].length
    };
}
