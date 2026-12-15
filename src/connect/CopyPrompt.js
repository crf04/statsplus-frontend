import { useEffect, useState } from 'react';

const COPIED_MS = 1600;

const CopyPrompt = ({ text, label }) => {
  const [blocked, setBlocked] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <>
      <button
        type="button"
        className="guide-copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setBlocked(false);
            setCopied(true);
          } catch {
            setBlocked(true);
          }
        }}
      >
        {copied ? 'Copied' : label}
      </button>
      {blocked && (
        <span role="status">
          Copy manually: <span className="setup-manual">{text}</span>
        </span>
      )}
    </>
  );
};

export default CopyPrompt;
