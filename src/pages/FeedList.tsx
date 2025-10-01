import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { parseRSSFeed, type RSSItem } from '../utils/rssParser';
import { toggleBookmark, isBookmarked } from '../utils/bookmarks';
import './FeedList.css';

const DEFAULT_FEEDS = [
  { name: 'Backchannel', url: 'https://medium.com/feed/backchannel' },
  { name: 'Techcrunch', url: 'https://techcrunch.com/startups/feed/' },
  { name: 'The Economist', url: 'https://medium.com/feed/the-economist' }
];

export default function FeedList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [items, setItems] = useState<RSSItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedTitle, setFeedTitle] = useState('');
  const [bookmarkedItems, setBookmarkedItems] = useState<Set<string>>(new Set());
  const [selectedFeed, setSelectedFeed] = useState(searchParams.get('feed') || DEFAULT_FEEDS[0].url);

  useEffect(() => {
    loadFeed(selectedFeed);
  }, [selectedFeed]);

  async function loadFeed(url: string) {
    setLoading(true);
    setError(null);
    try {
      const feed = await parseRSSFeed(url);
      setFeedTitle(feed.title);
      setItems(feed.items);

      // Update bookmarked items state
      const bookmarked = new Set<string>();
      feed.items.forEach(item => {
        if (isBookmarked(item.id)) {
          bookmarked.add(item.id);
        }
      });
      setBookmarkedItems(bookmarked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load feed');
    } finally {
      setLoading(false);
    }
  }

  function handleFeedChange(url: string) {
    setSelectedFeed(url);
    setSearchParams({ feed: url });
  }

  function handleBookmarkToggle(e: React.MouseEvent, itemId: string) {
    e.stopPropagation();
    const nowBookmarked = toggleBookmark(itemId);

    setBookmarkedItems(prev => {
      const newSet = new Set(prev);
      if (nowBookmarked) {
        newSet.add(itemId);
      } else {
        newSet.delete(itemId);
      }
      return newSet;
    });
  }

  function handleItemClick(item: RSSItem) {
    navigate(`/story/${encodeURIComponent(item.id)}`, { state: { item } });
  }

  function formatDate(dateString: string): string {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateString;
    }
  }

  return (
    <div className="feed-list-container">
      <header className="header">
        <h1>RSS Reader</h1>
        <div className="feed-selector">
          <select
            value={selectedFeed}
            onChange={(e) => handleFeedChange(e.target.value)}
            className="feed-dropdown"
          >
            {DEFAULT_FEEDS.map(feed => (
              <option key={feed.url} value={feed.url}>
                {feed.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {loading && <div className="loading">Loading feed...</div>}

      {error && (
        <div className="error">
          <p>Error: {error}</p>
          <button onClick={() => loadFeed(selectedFeed)}>Retry</button>
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="feed-header">
            <h2>{feedTitle}</h2>
            <p className="feed-count">{items.length} stories</p>
          </div>

          <div className="items-list">
            {items.map(item => (
              <article
                key={item.id}
                className="item-card"
                onClick={() => handleItemClick(item)}
              >
                {item.thumbnail && (
                  <div className="item-thumbnail">
                    <img src={item.thumbnail} alt="" />
                  </div>
                )}

                <div className="item-content">
                  <h3 className="item-title">{item.title}</h3>

                  <div className="item-meta">
                    {item.creator && <span className="item-author">{item.creator}</span>}
                    {item.pubDate && (
                      <span className="item-date">{formatDate(item.pubDate)}</span>
                    )}
                  </div>

                  {item.categories && item.categories.length > 0 && (
                    <div className="item-categories">
                      {item.categories.slice(0, 3).map((cat, idx) => (
                        <span key={idx} className="category-tag">
                          {cat}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  className={`bookmark-btn ${bookmarkedItems.has(item.id) ? 'bookmarked' : ''}`}
                  onClick={(e) => handleBookmarkToggle(e, item.id)}
                  aria-label={bookmarkedItems.has(item.id) ? 'Remove bookmark' : 'Add bookmark'}
                >
                  {bookmarkedItems.has(item.id) ? '★' : '☆'}
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
