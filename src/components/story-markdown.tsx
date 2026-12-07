import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import { linkCitations } from "@/lib/ai/cite";
import type { PictureInfo } from "@/lib/media-library";
import { isUploaded, smallVersion } from "@/lib/media-url";

// Story text comes from the database as Markdown. A single line break shows
// as a new line, as writers expect (a blank line still starts a new
// paragraph). Raw HTML is dropped and
// links to other sites open without passing on who sent the reader.
// Source numbers like [1] or [1, 3] are shown raised, each linking to the
// numbered source at the end of the story. Pictures come only from the
// newsroom's picture library (![](/media/…)) and show the description,
// caption and credit in the reader's language; any other picture is left out.
function components(pictures: Record<string, PictureInfo>): Components {
  return {
    h1: ({ children }) => <h2>{children}</h2>,
    // A picture on its own line becomes a figure, which can't sit inside a paragraph.
    p: ({ node, children }) => {
      const only = node?.children.length === 1 ? node.children[0] : null;
      if (only?.type === "element" && only.tagName === "img") return <>{children}</>;
      return <p>{children}</p>;
    },
    img: ({ src }) => {
      if (typeof src !== "string" || !isUploaded(src)) return null;
      const info = pictures[src];
      return (
        <figure className="story-figure">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            srcSet={`${smallVersion(src)} 640w, ${src} 2000w`}
            sizes="(min-width: 1024px) 720px, 100vw"
            alt={info?.alt ?? ""}
            width={info?.width ?? undefined}
            height={info?.height ?? undefined}
            loading="lazy"
          />
          {info?.caption || info?.credit ? (
            <figcaption>
              {info.caption}
              {info.caption && info.credit ? " " : null}
              {info.credit ? <span className="credit">{info.credit}</span> : null}
            </figcaption>
          ) : null}
        </figure>
      );
    },
    a: ({ href, children }) => {
      if (href?.startsWith("#cite-")) {
        const ns = href.slice(6).split("-");
        return (
          <sup className="cite" dir="ltr">
            [
            {ns.map((n, i) => (
              <span key={n}>
                {i > 0 && ", "}
                <a href={`#source-${n}`}>{n}</a>
              </span>
            ))}
            ]
          </sup>
        );
      }
      const external = /^https?:\/\//i.test(href ?? "");
      return (
        <a href={href} {...(external ? { rel: "nofollow noopener noreferrer", target: "_blank" } : {})}>
          {children}
        </a>
      );
    },
  };
}

/**
 * `sourceCount`: how many sources the story lists; citations above it stay plain text.
 * `pictures`: library details for the pictures in the text, in the page's language.
 */
export function StoryMarkdown({
  children,
  sourceCount = 99,
  pictures = {},
}: {
  children: string;
  sourceCount?: number;
  pictures?: Record<string, PictureInfo>;
}) {
  return (
    <Markdown components={components(pictures)} remarkPlugins={[remarkBreaks]} skipHtml>
      {linkCitations(children, sourceCount)}
    </Markdown>
  );
}
