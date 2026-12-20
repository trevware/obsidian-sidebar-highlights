/**
 * Where `#tags` are in a piece of text, by Obsidian's rule: a tag starts
 * after a space or at the start, and isn't only digits. So a `#` inside a
 * word or a web address (`C#`, `issue#12`, `…/loop/#id=…`) stays text, and
 * so does `#123`. The same rule Things sync uses for a line's tags.
 *
 * Kept free of Obsidian imports so it can be unit tested directly.
 */

const TAG = /(^|\s)#((?=[\p{L}\p{N}\p{M}_/-]*[\p{L}\p{M}_/-])[\p{L}\p{N}\p{M}_/-]+)/gu;

/** Each tag in the text: where its `#` is, how long it is with the `#`, and its name. */
export function findTags(text: string): Array<{ index: number; length: number; name: string }> {
    return [...text.matchAll(TAG)].map(match => ({
        index: (match.index ?? 0) + match[1].length,
        length: match[2].length + 1,
        name: match[2]
    }));
}

/** The names of the text's tags, in order, without the `#`. */
export function tagsIn(text: string): string[] {
    return findTags(text).map(tag => tag.name);
}
