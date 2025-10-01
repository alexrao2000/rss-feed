import { useState, useEffect } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { type RSSItem } from '../utils/rssParser';
import { toggleBookmark, isBookmarked } from '../utils/bookmarks';
import './StoryDetail.css';

export default function StoryDetail() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();

  const [item, setItem] = useState<RSSItem | null>(location.state?.item || null);
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    if (item) {
      setBookmarked(isBookmarked(item.id));
    }
  }, [item]);

  function handleBookmarkToggle() {
    if (!item) return;
    const nowBookmarked = toggleBookmark(item.id);
    setBookmarked(nowBookmarked);
  }

  function formatDate(dateString: string): string {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateString;
    }
  }

  function createMarkup(html: string) {
    return { __html: html };
  }

  function handleFacebookShare() {
    if (!item) return;
    const url = encodeURIComponent(item.link || window.location.href);
    const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    window.open(facebookUrl, '_blank', 'width=600,height=400');
  }

  function handleTwitterShare() {
    if (!item) return;
    const url = encodeURIComponent(item.link || window.location.href);
    const text = encodeURIComponent(item.title);
    const twitterUrl = `https://twitter.com/intent/tweet?url=${url}&text=${text}`;
    window.open(twitterUrl, '_blank', 'width=600,height=400');
  }

  function handleEmailShare() {
    if (!item) return;
    const subject = encodeURIComponent(item.title);
    const body = encodeURIComponent(`Check out this article: ${item.title}\n\n${item.link || window.location.href}`);
    const emailUrl = `mailto:?subject=${subject}&body=${body}`;
    window.location.href = emailUrl;
  }

  if (!item) {
    return (
      <div className="story-detail-container">
        <div className="error">
          <p>Story not found</p>
          <button onClick={() => navigate('/')}>Back to Feed</button>
        </div>
      </div>
    );
  }

  return (
    <div className="story-detail-container">
      <header className="story-header">
        <button onClick={() => navigate(-1)} className="back-btn">
          ← Back
        </button>
        <button
          onClick={handleBookmarkToggle}
          className={`bookmark-btn ${bookmarked ? 'bookmarked' : ''}`}
          aria-label={bookmarked ? 'Remove bookmark' : 'Add bookmark'}
        >
          {bookmarked ? '★' : '☆'} {bookmarked ? 'Bookmarked' : 'Bookmark'}
        </button>
      </header>

      <article className="story-article">
        <h1 className="story-title">{item.title}</h1>

        <div className="story-meta">
          {item.creator && (
            <span className="story-author">By {item.creator}</span>
          )}
          {item.pubDate && (
            <span className="story-date">{formatDate(item.pubDate)}</span>
          )}
        </div>

        {item.categories && item.categories.length > 0 && (
          <div className="story-categories">
            {item.categories.map((cat, idx) => (
              <span key={idx} className="category-tag">
                {cat}
              </span>
            ))}
          </div>
        )}

        {item.thumbnail && (
          <div className="story-thumbnail">
            <img src={item.thumbnail} alt="" />
          </div>
        )}

        <div
          className="story-content"
          dangerouslySetInnerHTML={createMarkup(item.content)}
        />

        <div className="social-sharing">
          <h3>Share this article</h3>
          <div className="social-buttons">
            <button
              onClick={handleFacebookShare}
              className="social-btn facebook-btn"
              aria-label="Share on Facebook"
            >
              📘 Facebook
            </button>
            <button
              onClick={handleTwitterShare}
              className="social-btn twitter-btn"
              aria-label="Share on Twitter"
            >
              🐦 Tweet
            </button>
            <button
              onClick={handleEmailShare}
              className="social-btn email-btn"
              aria-label="Share via Email"
            >
              📧 Email
            </button>
          </div>
        </div>

        {item.link && (
          <div className="story-footer">
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="original-link"
            >
              Read original article →
            </a>
          </div>
        )}
      </article>
    </div>
  );
}
