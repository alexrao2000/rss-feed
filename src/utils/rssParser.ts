export interface RSSItem {
  id: string;
  title: string;
  link: string;
  pubDate: string;
  description: string;
  content: string;
  creator?: string;
  categories?: string[];
  thumbnail?: string;
}

export interface RSSFeed {
  title: string;
  description: string;
  link: string;
  items: RSSItem[];
}

export async function parseRSSFeed(url: string, signal?: AbortSignal): Promise<RSSFeed> {
  // Use a CORS proxy for fetching RSS feeds
  const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;

  const response = await fetch(proxyUrl, { signal });
  const xmlText = await response.text();

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'text/xml');

  // Check for RSS or Atom feed
  const isAtom = xmlDoc.querySelector('feed') !== null;

  if (isAtom) {
    return parseAtomFeed(xmlDoc, url);
  } else {
    return parseRSSFormat(xmlDoc, url);
  }
}

function parseRSSFormat(xmlDoc: Document, feedUrl: string): RSSFeed {
  const channel = xmlDoc.querySelector('channel');
  const title = channel?.querySelector('title')?.textContent || 'Unknown Feed';
  const description = channel?.querySelector('description')?.textContent || '';
  const link = channel?.querySelector('link')?.textContent || feedUrl;

  const items = Array.from(xmlDoc.querySelectorAll('item')).map((item, index) => {
    const itemTitle = item.querySelector('title')?.textContent || 'Untitled';
    const itemLink = item.querySelector('link')?.textContent || '';
    const pubDate = item.querySelector('pubDate')?.textContent || '';
    const description = item.querySelector('description')?.textContent || '';

    // Try to get content from various possible tags
    const contentEncoded = item.querySelector('content\\:encoded, encoded')?.textContent;
    const content = contentEncoded || description;

    const creator = item.querySelector('dc\\:creator, creator')?.textContent;

    const categories = Array.from(item.querySelectorAll('category'))
      .map(cat => cat.textContent || '')
      .filter(Boolean);

    // Try to extract thumbnail
    const thumbnail =
      item.querySelector('media\\:thumbnail, thumbnail')?.getAttribute('url') ||
      item.querySelector('media\\:content, content')?.getAttribute('url') ||
      item.querySelector('enclosure')?.getAttribute('url') ||
      extractImageFromContent(content);

    return {
      id: itemLink || `${feedUrl}-${index}`,
      title: itemTitle,
      link: itemLink,
      pubDate,
      description,
      content,
      creator,
      categories,
      thumbnail: thumbnail || undefined
    };
  });

  return { title, description, link, items };
}

function parseAtomFeed(xmlDoc: Document, feedUrl: string): RSSFeed {
  const feed = xmlDoc.querySelector('feed');
  const title = feed?.querySelector('title')?.textContent || 'Unknown Feed';
  const subtitle = feed?.querySelector('subtitle')?.textContent || '';
  const link = feed?.querySelector('link')?.getAttribute('href') || feedUrl;

  const items = Array.from(xmlDoc.querySelectorAll('entry')).map((entry, index) => {
    const itemTitle = entry.querySelector('title')?.textContent || 'Untitled';
    const itemLink = entry.querySelector('link')?.getAttribute('href') || '';
    const published = entry.querySelector('published')?.textContent ||
                      entry.querySelector('updated')?.textContent || '';
    const summary = entry.querySelector('summary')?.textContent || '';
    const content = entry.querySelector('content')?.textContent || summary;

    const author = entry.querySelector('author name')?.textContent;

    const categories = Array.from(entry.querySelectorAll('category'))
      .map(cat => cat.getAttribute('term') || '')
      .filter(Boolean);

    const thumbnail = extractImageFromContent(content);

    return {
      id: entry.querySelector('id')?.textContent || itemLink || `${feedUrl}-${index}`,
      title: itemTitle,
      link: itemLink,
      pubDate: published,
      description: summary,
      content,
      creator: author,
      categories,
      thumbnail: thumbnail || undefined
    };
  });

  return { title, description: subtitle, link, items };
}

function extractImageFromContent(html: string): string | null {
  const imgMatch = html.match(/<img[^>]+src="([^">]+)"/);
  return imgMatch ? imgMatch[1] : null;
}
