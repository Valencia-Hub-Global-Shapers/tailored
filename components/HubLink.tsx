import { hubUrl } from '@/lib/site';

const NAME = /Global Shapers Valencia(?: Hub)?/;

// Renders a sentence and turns the hub's name into a link to its website.
export function WithHubLink({ text, locale, className }: { text: string; locale: string; className?: string }) {
  const match = text.match(NAME);
  if (!match || match.index === undefined) return <>{text}</>;
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  return (
    <>
      {before}
      <a className={className ?? 'hub-link'} href={hubUrl(locale)} target="_blank" rel="noreferrer">
        {match[0]}
      </a>
      {after}
    </>
  );
}
