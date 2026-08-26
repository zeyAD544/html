import React, { useMemo, useState, useEffect } from 'react';
import { Eye, RefreshCw, FileCode2 } from 'lucide-react';
import { FileItem } from '../../types/ide';
import { PreviewService } from '../../services/preview/previewService';
import { PanelMast } from '../layout/PanelMast';

interface PreviewPanelProps {
  files: FileItem[];
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({ files }) => {
  const htmlFiles = useMemo(() => PreviewService.htmlFiles(files), [files]);
  const entry = useMemo(() => PreviewService.entryFile(files), [files]);
  const [selectedPath, setSelectedPath] = useState<string>(entry?.path || '');
  const [nonce, setNonce] = useState(0);

  // Follow the entry file when the project changes (e.g. first HTML added).
  useEffect(() => {
    if (entry && !htmlFiles.some(f => f.path === selectedPath)) {
      setSelectedPath(entry.path);
    }
  }, [entry, htmlFiles, selectedPath]);

  const doc = useMemo(
    () => (selectedPath ? PreviewService.buildDoc(files, selectedPath) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, selectedPath, nonce]
  );

  return (
    <div className="h-full flex flex-col text-ink select-none overflow-hidden">
      <PanelMast
        eyebrow="Observatory · preview"
        title="Live Preview"
        accent="ion"
        action={
          <button
            onClick={() => setNonce(v => v + 1)}
            className="interactive flex items-center gap-1.5 font-mono text-[10px] text-faint hover:text-moon"
            title="Reload preview"
          >
            <RefreshCw className="w-3 h-3" />
            Reload
          </button>
        }
      />

      {/* HTML file picker (when the project has several) */}
      {htmlFiles.length > 1 && (
        <div className="shrink-0 px-5 pt-3 flex items-center gap-2">
          <FileCode2 className="w-3.5 h-3.5 text-faint shrink-0" />
          <select
            value={selectedPath}
            onChange={e => setSelectedPath(e.target.value)}
            className="obs-input px-2.5 py-1.5 text-xs font-mono cursor-pointer max-w-xs"
          >
            {htmlFiles.map(f => (
              <option key={f.path} value={f.path}>{f.path}</option>
            ))}
          </select>
        </div>
      )}

      <div className="flex-1 min-h-0 p-4">
        {selectedPath ? (
          <iframe
            key={`${selectedPath}_${nonce}`}
            title="Project preview"
            srcDoc={doc}
            sandbox="allow-scripts allow-forms allow-popups allow-modals"
            className="w-full h-full rounded-xl border border-line bg-white"
          />
        ) : (
          <div className="h-full flex items-center justify-center">
            <p className="font-mono text-[11px] text-faint">No HTML file selected.</p>
          </div>
        )}
      </div>
    </div>
  );
};
