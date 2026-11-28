import { useEffect, useRef, useState } from 'react';
import { downloadBlob, prefersShare, shareFile } from '../lib/pdf';
import { Button } from './ui';

export interface PdfJob {
  blob: Blob;
  filename: string;
  text: string;
}

type State = { status: 'idle' } | { status: 'making' } | { status: 'ready'; file: File; text: string } | { status: 'error'; message: string };

/**
 * Makes a PDF and hands it to the share sheet (phones) or downloads it (computers).
 * iOS only opens the share sheet from a direct tap, so on phones the PDF is prepared first
 * (automatically when `auto` is set) and the tap itself shares it instantly.
 */
export function PdfButton({
  make,
  version,
  auto,
  label = 'Share PDF',
  variant = 'ghost',
  size = 'md',
  className,
}: {
  make: () => Promise<PdfJob>;
  /** Change this when the bill changes, so a stale PDF is never shared. */
  version: string;
  auto?: boolean;
  label?: string;
  variant?: 'coral' | 'ink' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const share = useRef(prefersShare()).current;
  const makeRef = useRef(make);
  makeRef.current = make;
  const run = useRef(0);

  async function prepare(): Promise<PdfJob | null> {
    const id = ++run.current;
    setState({ status: 'making' });
    try {
      const job = await makeRef.current();
      if (id !== run.current) return null;
      if (share) setState({ status: 'ready', file: new File([job.blob], job.filename, { type: 'application/pdf' }), text: job.text });
      else setState({ status: 'idle' });
      return job;
    } catch (e) {
      if (id === run.current) setState({ status: 'error', message: (e as Error).message });
      return null;
    }
  }

  useEffect(() => {
    run.current++;
    setState({ status: 'idle' });
    if (auto && share) void prepare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, auto]);

  function onClick() {
    if (state.status === 'ready') {
      // Synchronous call inside the tap: required by iOS.
      shareFile(state.file, state.text).catch(() => downloadBlob(state.file, state.file.name));
      return;
    }
    if (state.status === 'making') return;
    void prepare().then((job) => {
      if (job && !share) downloadBlob(job.blob, job.filename);
    });
  }

  const text =
    state.status === 'making'
      ? 'Making PDF…'
      : state.status === 'ready'
        ? `⇢ ${label}`
        : state.status === 'error'
          ? 'Try again'
          : share
            ? `Prepare PDF`
            : `⇣ ${label.replace('Share', 'Download')}`;

  return (
    <Button variant={state.status === 'ready' && variant === 'ghost' ? 'ink' : variant} size={size} className={className} onClick={onClick} aria-busy={state.status === 'making'}>
      {text}
    </Button>
  );
}
