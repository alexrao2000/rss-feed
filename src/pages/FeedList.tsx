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
  const [currentAbortController, setCurrentAbortController] = useState<AbortController | null>(null);

  useEffect(() => {
    loadFeed(selectedFeed);
  }, [selectedFeed]);

  async function loadFeed(url: string) {
    // Cancel any existing request
    if (currentAbortController) {
      currentAbortController.abort();
    }
    
    // Create new abort controller for this request
    const abortController = new AbortController();
    setCurrentAbortController(abortController);
    
    setLoading(true);
    setError(null);
    
    const startTime = Date.now();
    const maxRetryTime = 60000; // 1 minute
    let attempt = 0;
    const maxAttempts = 10;
    
    while (Date.now() - startTime < maxRetryTime && attempt < maxAttempts) {
      // Check if request was cancelled
      if (abortController.signal.aborted) {
        return;
      }
      
      try {
        const feed = await parseRSSFeed(url, abortController.signal);
        
        // Check again if request was cancelled after the fetch
        if (abortController.signal.aborted) {
          return;
        }
        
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
        
        setLoading(false);
        setCurrentAbortController(null);
        return; // Success, exit the retry loop
      } catch (err) {
        // If request was cancelled, don't retry
        if (abortController.signal.aborted) {
          return;
        }
        
        attempt++;
        const elapsed = Date.now() - startTime;
        
        // If we've tried for at least a minute or hit max attempts, show error
        if (elapsed >= maxRetryTime || attempt >= maxAttempts) {
          setError(err instanceof Error ? err.message : 'Failed to load feed after multiple attempts');
          setLoading(false);
          setCurrentAbortController(null);
          return;
        }
        
        // Exponential backoff: wait 1s, 2s, 4s, 8s, etc. (max 10s)
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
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

  function handleFacebookShare(e: React.MouseEvent, item: RSSItem) {
    e.stopPropagation();
    const url = encodeURIComponent(item.link || window.location.href);
    const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    window.open(facebookUrl, '_blank', 'width=600,height=400');
  }

  function handleTwitterShare(e: React.MouseEvent, item: RSSItem) {
    e.stopPropagation();
    const url = encodeURIComponent(item.link || window.location.href);
    const text = encodeURIComponent(item.title);
    const twitterUrl = `https://twitter.com/intent/tweet?url=${url}&text=${text}`;
    window.open(twitterUrl, '_blank', 'width=600,height=400');
  }

  function handleEmailShare(e: React.MouseEvent, item: RSSItem) {
    e.stopPropagation();
    const subject = encodeURIComponent(item.title);
    const body = encodeURIComponent(`Check out this article: ${item.title}\n\n${item.link || window.location.href}`);
    const emailUrl = `mailto:?subject=${subject}&body=${body}`;
    window.location.href = emailUrl;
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

                <div className="item-actions">
                  <div className="social-buttons">
                    <button
                      onClick={(e) => handleFacebookShare(e, item)}
                      className="social-btn facebook-btn"
                      aria-label="Share on Facebook"
                      title="Share on Facebook"
                    >
                      📘
                    </button>
                    <button
                      onClick={(e) => handleTwitterShare(e, item)}
                      className="social-btn twitter-btn"
                      aria-label="Share on Twitter"
                      title="Share on Twitter"
                    >
                      🐦
                    </button>
                    <button
                      onClick={(e) => handleEmailShare(e, item)}
                      className="social-btn email-btn"
                      aria-label="Share via Email"
                      title="Share via Email"
                    >
                      📧
                    </button>
                  </div>
                  <button
                    className={`bookmark-btn ${bookmarkedItems.has(item.id) ? 'bookmarked' : ''}`}
                    onClick={(e) => handleBookmarkToggle(e, item.id)}
                    aria-label={bookmarkedItems.has(item.id) ? 'Remove bookmark' : 'Add bookmark'}
                  >
                    {bookmarkedItems.has(item.id) ? '★' : '☆'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
