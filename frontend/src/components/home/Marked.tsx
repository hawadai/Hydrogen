/** A made-up message with its suspicious parts, written *like this*, marked in red. Nothing in it can be clicked. */
export function Marked({ text, show = true }: { text: string; show?: boolean }) {
  return (
    <p className="break-words rounded-2xl border border-line bg-raised p-4">
      {text.split('*').map((part, i) =>
        i % 2 && show ? <mark key={i} className="rounded bg-high/15 px-0.5 font-semibold text-high underline decoration-high/50">{part}</mark> : part,
      )}
    </p>
  );
}
