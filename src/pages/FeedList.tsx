import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { parseRSSFeed, type RSSItem } from '../utils/rssParser';
import { toggleBookmark, isBookmarked } from '../utils/bookmarks';
import type { RootState } from '../store';
import { addCustomFeed as addCustomFeedAction, removeCustomFeed as removeCustomFeedAction, setSelectedFeeds, toggleFeedSelection as toggleFeedSelectionAction } from '../store/feedsSlice';
import { logout } from '../store/userSlice';
import Login from '../components/Login';
import './FeedList.css';

const DEFAULT_FEEDS = [
  { name: 'Backchannel', url: 'https://medium.com/feed/backchannel' },
  { name: 'TechCrunch', url: 'https://techcrunch.com/startups/feed/' },
  { name: 'The Economist', url: 'https://medium.com/feed/the-economist' }
];

export default function FeedList() {
  const [searchParams, _] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // Redux state
  const customFeeds = useSelector((state: RootState) => state.feeds.customFeeds);
  const selectedFeeds = useSelector((state: RootState) => state.feeds.selectedFeeds);
  const userProfile = useSelector((state: RootState) => state.user.profile);

  const [items, setItems] = useState<RSSItem[]>([]);
  const [feedTitle, setFeedTitle] = useState('');
  const [bookmarkedItems, setBookmarkedItems] = useState<Set<string>>(new Set());
  const [showMultiSelect, setShowMultiSelect] = useState(false);
  const [showAddFeed, setShowAddFeed] = useState(false);
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [feedToDelete, setFeedToDelete] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Feed loading queue management
  const [feedCache, setFeedCache] = useState<Map<string, { items: RSSItem[], title: string }>>(new Map());
  const [activeRequests, setActiveRequests] = useState<Map<string, AbortController>>(new Map());

  // Initialize selected feeds from URL or default
  useEffect(() => {
    if (selectedFeeds.length === 0) {
      const feedFromUrl = searchParams.get('feed');
      dispatch(setSelectedFeeds([feedFromUrl || DEFAULT_FEEDS[0].url]));
    }
  }, []);

  useEffect(() => {
    if (selectedFeeds.length > 0) {
      loadFeeds(selectedFeeds);
    }
  }, [selectedFeeds]);

  useEffect(() => {
    // Close multiselect dropdown when clicking outside
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement;
      if (!target.closest('.multiselect-container')) {
        setShowMultiSelect(false);
      }
    }

    if (showMultiSelect) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showMultiSelect]);

  const allFeeds = [...DEFAULT_FEEDS, ...customFeeds];

  function addCustomFeed() {
    if (!newFeedName.trim() || !newFeedUrl.trim()) return;

    const newFeed = { name: newFeedName.trim(), url: newFeedUrl.trim() };
    dispatch(addCustomFeedAction(newFeed));

    // Clear form and hide it
    setNewFeedName('');
    setNewFeedUrl('');
    setShowAddFeed(false);
  }

  function handleDeleteClick(feedUrl: string) {
    setFeedToDelete(feedUrl);
    setShowDeleteModal(true);
  }

  function confirmDeleteFeed() {
    if (!feedToDelete) return;

    // Check if it's a custom feed
    const isCustomFeed = customFeeds.some(f => f.url === feedToDelete);

    if (isCustomFeed) {
      // Remove from custom feeds
      dispatch(removeCustomFeedAction(feedToDelete));
    }

    // If the removed feed was selected, remove it from selection
    const filtered = selectedFeeds.filter(url => url !== feedToDelete);
    const allFeedsAfterDelete = allFeeds.filter(f => f.url !== feedToDelete);

    if (filtered.length > 0) {
      dispatch(setSelectedFeeds(filtered));
    } else if (allFeedsAfterDelete.length > 0) {
      dispatch(setSelectedFeeds([allFeedsAfterDelete[0].url]));
    } else {
      dispatch(setSelectedFeeds([]));
    }

    setShowDeleteModal(false);
    setFeedToDelete(null);
  }

  function cancelDelete() {
    setShowDeleteModal(false);
    setFeedToDelete(null);
  }

  async function loadFeeds(urls: string[]) {
    if (urls.length === 0) return;

    setLoading(true);
    setError(null);

    try {
      // Load feeds with caching and queue management
      const feedPromises = urls.map(url => loadFeedWithCache(url));
      const results = await Promise.allSettled(feedPromises);

      // Combine all successful feeds
      const allItems: RSSItem[] = [];
      const feedNames: string[] = [];

      results.forEach((result) => {
        if (result.status === 'fulfilled' && result.value) {
          allItems.push(...result.value.items);
          feedNames.push(result.value.title);
        }
      });

      // Sort by date (newest first)
      allItems.sort((a, b) => {
        const dateA = a.pubDate ? new Date(a.pubDate).getTime() : 0;
        const dateB = b.pubDate ? new Date(b.pubDate).getTime() : 0;
        return dateB - dateA;
      });

      setFeedTitle(urls.length === 1 ? feedNames[0] : `${feedNames.length} feeds`);
      setItems(allItems);

      // Update bookmarked items state
      const bookmarked = new Set<string>();
      allItems.forEach(item => {
        if (isBookmarked(item.id)) {
          bookmarked.add(item.id);
        }
      });
      setBookmarkedItems(bookmarked);

      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load feeds');
      setLoading(false);
    }
  }

  async function loadFeedWithCache(url: string) {
    // Check cache first
    if (feedCache.has(url)) {
      return feedCache.get(url)!;
    }

    // Check if already loading
    if (activeRequests.has(url)) {
      // Wait for existing request to complete
      const controller = activeRequests.get(url)!;
      try {
        await new Promise((resolve, reject) => {
          controller.signal.addEventListener('abort', () => {
            if (feedCache.has(url)) {
              resolve(feedCache.get(url));
            } else {
              reject(new Error('Request aborted'));
            }
          });
        });
        return feedCache.get(url);
      } catch {
        // If aborted or error, fall through to fetch again
      }
    }

    // Create new request
    const controller = new AbortController();
    setActiveRequests(prev => new Map(prev).set(url, controller));

    try {
      const feed = await loadSingleFeed(url, controller.signal);

      // Cache the result
      setFeedCache(prev => new Map(prev).set(url, feed));

      // Remove from active requests
      setActiveRequests(prev => {
        const next = new Map(prev);
        next.delete(url);
        return next;
      });

      return feed;
    } catch (err) {
      // Remove from active requests on error
      setActiveRequests(prev => {
        const next = new Map(prev);
        next.delete(url);
        return next;
      });
      throw err;
    }
  }

  async function loadSingleFeed(url: string, signal: AbortSignal) {
    const startTime = Date.now();
    const maxRetryTime = 60000; // 1 minute
    let attempt = 0;
    const maxAttempts = 10;

    while (Date.now() - startTime < maxRetryTime && attempt < maxAttempts) {
      // Check if request was cancelled
      if (signal.aborted) {
        throw new Error('Request cancelled');
      }

      try {
        const feed = await parseRSSFeed(url, signal);

        // Check again if request was cancelled after the fetch
        if (signal.aborted) {
          throw new Error('Request cancelled');
        }

        return feed; // Success, exit the retry loop
      } catch (err) {
        // If request was cancelled, don't retry
        if (signal.aborted) {
          throw err;
        }

        attempt++;
        const elapsed = Date.now() - startTime;

        // If we've tried for at least a minute or hit max attempts, throw error
        if (elapsed >= maxRetryTime || attempt >= maxAttempts) {
          throw new Error(err instanceof Error ? err.message : 'Failed to load feed after multiple attempts');
        }

        // Exponential backoff: wait 1s, 2s, 4s, 8s, etc. (max 10s)
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    throw new Error('Failed to load feed');
  }

  function toggleFeedSelection(url: string) {
    dispatch(toggleFeedSelectionAction(url));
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

  function handleLogout() {
    dispatch(logout());
  }

  return (
    <div className="feed-list-container">
      <header className="header">
        <div className="header-left">
          <h1>RSS Reader</h1>
        </div>
        <div className="header-center">
          <div className="feed-selector">
          <div className="multiselect-container">
            <button
              className="multiselect-trigger"
              onClick={() => setShowMultiSelect(!showMultiSelect)}
            >
              {selectedFeeds.length === 1
                ? allFeeds.find(f => f.url === selectedFeeds[0])?.name
                : `${selectedFeeds.length} feeds selected`}
              <span className="dropdown-arrow">{showMultiSelect ? '▲' : '▼'}</span>
            </button>
            {showMultiSelect && (
              <div className="multiselect-dropdown">
                {allFeeds.map(feed => (
                  <div key={feed.url} className="multiselect-option">
                    <label className="multiselect-option-label">
                      <input
                        type="checkbox"
                        checked={selectedFeeds.includes(feed.url)}
                        onChange={() => toggleFeedSelection(feed.url)}
                      />
                      <span>{feed.name}</span>
                    </label>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClick(feed.url);
                      }}
                      className="delete-feed-icon"
                      title="Delete this feed"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
            <button
              onClick={() => setShowAddFeed(!showAddFeed)}
              className="add-feed-btn"
              title="Add custom RSS feed"
            >
              {showAddFeed ? '✕' : '+'}
            </button>
          </div>
        </div>
        <div className="header-right">
          {userProfile ? (
            <div className="user-profile">
              <img src={userProfile.picture} alt={userProfile.name} className="user-avatar" />
              <span className="user-name">{userProfile.name}</span>
              <button onClick={handleLogout} className="logout-btn">Logout</button>
            </div>
          ) : (
            <Login inline />
          )}
        </div>
      </header>

      {showAddFeed && (
        <div className="add-feed-form">
          <h3>Add Custom RSS Feed</h3>
          <div className="form-group">
            <label htmlFor="feed-name">Feed Name:</label>
            <input
              id="feed-name"
              type="text"
              value={newFeedName}
              onChange={(e) => setNewFeedName(e.target.value)}
              placeholder="e.g., My Blog"
              className="form-input"
            />
          </div>
          <div className="form-group">
            <label htmlFor="feed-url">RSS URL:</label>
            <input
              id="feed-url"
              type="url"
              value={newFeedUrl}
              onChange={(e) => setNewFeedUrl(e.target.value)}
              placeholder="https://example.com/feed.xml"
              className="form-input"
            />
          </div>
          <div className="form-actions">
            <button onClick={addCustomFeed} className="add-btn" disabled={!newFeedName.trim() || !newFeedUrl.trim()}>
              Add Feed
            </button>
            <button onClick={() => setShowAddFeed(false)} className="cancel-btn">
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading && <div className="loading">Loading feed... (This may take a while)</div>}

      {error && (
        <div className="error">
          <p>Error: {error}</p>
          <button onClick={() => loadFeeds(selectedFeeds)}>Retry</button>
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

      {showDeleteModal && (
        <div className="modal-overlay" onClick={cancelDelete}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Delete Feed</h3>
            <p>Are you sure you want to delete this feed?</p>
            <div className="modal-actions">
              <button onClick={confirmDeleteFeed} className="confirm-btn">
                Delete
              </button>
              <button onClick={cancelDelete} className="cancel-btn">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
