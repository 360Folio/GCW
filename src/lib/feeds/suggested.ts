/*
 * Starter feeds shown on the Feeds page with an "Add" button. Checked on
 * 2026-11-29; feeds change, so each one is checked again when it's added.
 * Reuters and AP no longer publish public RSS feeds.
 */
export type SuggestedFeed = { name: string; url: string; note: string };

export const SUGGESTED_FEEDS: { group: string; feeds: SuggestedFeed[] }[] = [
  {
    group: "International news",
    feeds: [
      { name: "BBC News – World", url: "https://feeds.bbci.co.uk/news/world/rss.xml", note: "UK public broadcaster" },
      { name: "The Guardian – World", url: "https://www.theguardian.com/world/rss", note: "UK daily" },
      { name: "Al Jazeera – All news", url: "https://www.aljazeera.com/xml/rss/all.xml", note: "Qatar-based, strong Middle East coverage" },
      { name: "France 24 – News", url: "https://www.france24.com/en/rss", note: "French public broadcaster" },
      { name: "DW – World", url: "https://rss.dw.com/rdf/rss-en-world", note: "German public broadcaster" },
      { name: "NPR – World", url: "https://feeds.npr.org/1004/rss.xml", note: "US public radio" },
      { name: "CBS News – World", url: "https://www.cbsnews.com/latest/rss/world", note: "US network" },
      { name: "Sky News – World", url: "https://feeds.skynews.com/feeds/rss/world.xml", note: "UK broadcaster" },
      { name: "The Independent – World", url: "https://www.independent.co.uk/news/world/rss", note: "UK daily" },
    ],
  },
  {
    group: "Official and humanitarian",
    feeds: [
      { name: "UN News – Peace and Security", url: "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml", note: "United Nations" },
      { name: "ReliefWeb – Headlines", url: "https://reliefweb.int/headlines/rss.xml", note: "UN OCHA humanitarian updates" },
      { name: "International Crisis Group", url: "https://www.crisisgroup.org/rss", note: "Conflict analysis and alerts" },
    ],
  },
  {
    group: "Pakistan and South Asia",
    feeds: [
      { name: "Dawn – Home", url: "https://www.dawn.com/feeds/home", note: "Pakistani daily" },
      { name: "Dawn – World", url: "https://www.dawn.com/feeds/world", note: "Pakistani daily, world section" },
      { name: "The Express Tribune", url: "https://tribune.com.pk/feed/home", note: "Pakistani daily" },
      { name: "Geo News", url: "https://www.geo.tv/rss/1/1", note: "Pakistani broadcaster" },
      { name: "BBC Urdu", url: "https://feeds.bbci.co.uk/urdu/rss.xml", note: "In Urdu" },
      { name: "The Hindu – International", url: "https://www.thehindu.com/news/international/feeder/default.rss", note: "Indian daily" },
      { name: "The Diplomat", url: "https://thediplomat.com/feed/", note: "Asia-Pacific affairs" },
    ],
  },
  {
    group: "Regional and defence",
    feeds: [
      { name: "Middle East Eye", url: "https://www.middleeasteye.net/rss", note: "Middle East" },
      { name: "The Kyiv Independent", url: "https://kyivindependent.com/news-archive/rss/", note: "Ukraine" },
      { name: "War on the Rocks", url: "https://warontherocks.com/feed/", note: "Defence and strategy analysis" },
      { name: "Defense News", url: "https://www.defensenews.com/arc/outboundfeeds/rss/", note: "Military and defence industry" },
      { name: "Breaking Defense", url: "https://breakingdefense.com/feed/", note: "Military and defence industry" },
    ],
  },
];
