import Markdown, { type Components } from "react-markdown";
import { linkCitations } from "@/lib/ai/cite";

// Story text comes from the database as Markdown. Raw HTML is dropped and
// links to other sites open without passing on who sent the reader.
// Source numbers like [1] or [1, 3] are shown raised, each linking to the
// numbered source at the end of the story.
const components: Components = {
  h1: ({ children }) => <h2>{children}</h2>,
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

/** `sourceCount`: how many sources the story lists; citations above it stay plain text. */
export function StoryMarkdown({ children, sourceCount = 99 }: { children: string; sourceCount?: number }) {
  return (
    <Markdown components={components} skipHtml>
      {linkCitations(children, sourceCount)}
    </Markdown>
  );
}
