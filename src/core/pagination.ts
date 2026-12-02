export interface Page<T> {
    object: 'list';
    data: T[];
    has_more: boolean;
    next_cursor: string | null;
}

/**
 * Result of a `list()` call: `await` it for one page, or iterate it with `for await`
 * to walk every page.
 */
export type PageResult<T> = Promise<Page<T>> & AsyncIterable<T>;

export function paginate<T>(
    fetchPage: (cursor?: string) => Promise<Page<T>>,
): PageResult<T> {
    const first = fetchPage();
    // Avoid an unhandled rejection when only iteration is used.
    first.catch(() => undefined);

    const iterable: AsyncIterable<T> = {
        async *[Symbol.asyncIterator]() {
            let page = await first;
            while (true) {
                yield* page.data;
                if (!page.has_more || !page.next_cursor) return;
                page = await fetchPage(page.next_cursor);
            }
        },
    };

    return Object.assign(first, iterable);
}
