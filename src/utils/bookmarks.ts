const BOOKMARKS_KEY = 'rss-reader-bookmarks';

export function getBookmarks(): Set<string> {
  const stored = localStorage.getItem(BOOKMARKS_KEY);
  return stored ? new Set(JSON.parse(stored)) : new Set();
}

export function addBookmark(itemId: string): void {
  const bookmarks = getBookmarks();
  bookmarks.add(itemId);
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(Array.from(bookmarks)));
}

export function removeBookmark(itemId: string): void {
  const bookmarks = getBookmarks();
  bookmarks.delete(itemId);
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(Array.from(bookmarks)));
}

export function isBookmarked(itemId: string): boolean {
  return getBookmarks().has(itemId);
}

export function toggleBookmark(itemId: string): boolean {
  const bookmarked = isBookmarked(itemId);
  if (bookmarked) {
    removeBookmark(itemId);
  } else {
    addBookmark(itemId);
  }
  return !bookmarked;
}
