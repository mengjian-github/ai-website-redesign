import type { ReactNode } from "react";

/** Render the small inline Markdown vocabulary used by approved page copy. */
export function CopyText({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|~~[^~]+~~|\*\*[^*]+\*\*)/g).filter(Boolean);
  return <>{parts.map((part, index): ReactNode => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const external = /^https?:\/\//.test(link[2]);
      return <a key={index} href={link[2]} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{link[1]}</a>;
    }
    if (part.startsWith("~~") && part.endsWith("~~")) return <s key={index}>{part.slice(2, -2)}</s>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  })}</>;
}
