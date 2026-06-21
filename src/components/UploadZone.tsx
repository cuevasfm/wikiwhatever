'use client';

import { useEffect, useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/useIsMobile';

type DocType = 'md' | 'pdf' | 'zip' | 'txt' | 'html' | 'docx' | 'odt' | 'epub' | 'rtf';

interface StagedFile {
  file: File;
  type: DocType;
}

interface Props {
  onUploadComplete: () => void;
  onRequestEmbed: () => void;
  selectedFolder?: string | null;
}

function fileType(name: string): DocType | null {
  const lc = name.toLowerCase();
  if (lc.endsWith('.md')) return 'md';
  if (lc.endsWith('.pdf')) return 'pdf';
  if (lc.endsWith('.zip')) return 'zip';
  if (lc.endsWith('.txt')) return 'txt';
  if (lc.endsWith('.html') || lc.endsWith('.htm')) return 'html';
  if (lc.endsWith('.docx')) return 'docx';
  if (lc.endsWith('.odt')) return 'odt';
  if (lc.endsWith('.epub')) return 'epub';
  if (lc.endsWith('.rtf')) return 'rtf';
  return null;
}

function fmtSize(b: number) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(0) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}

const TYPE_COLOR: Record<DocType, string> = {
  md: 'var(--green)',
  pdf: 'var(--red)',
  zip: 'var(--amber)',
  txt: 'var(--fg-3)',
  html: 'var(--blue)',
  docx: 'var(--blue)',
  odt: 'var(--blue)',
  epub: 'var(--accent)',
  rtf: 'var(--fg-3)',
};

export function UploadZone({ onUploadComplete, onRequestEmbed, selectedFolder }: Props) {
  const isMobile = useIsMobile();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [staged, setStaged] = useState<StagedFile[]>([]);
  const [folder, setFolder] = useState('');
  const [manualFolder, setManualFolder] = useState(false);
  const [lastResult, setLastResult] = useState<{
    total: number;
    new: number;
    changed: number;
    needsEmbedding: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!manualFolder) {
      setFolder(selectedFolder ?? '');
    }
  }, [selectedFolder, manualFolder]);

  function stageFiles(incoming: FileList | File[]) {
    const accepted: StagedFile[] = [];
    const rejected: string[] = [];
    for (const f of Array.from(incoming)) {
      const t = fileType(f.name);
      if (t) accepted.push({ file: f, type: t });
      else rejected.push(f.name);
    }
    if (accepted.length === 0) {
      setError('Formato no soportado. Acepta: .md, .pdf, .zip, .txt, .docx, .odt, .epub, .rtf, .html');
      return;
    }
    if (rejected.length > 0) {
      setError(`Ignorados (formato no soportado): ${rejected.join(', ')}`);
    } else {
      setError(null);
    }
    setLastResult(null);
    setStaged((prev) => {
      const names = new Set(prev.map((s) => s.file.name));
      return [...prev, ...accepted.filter((a) => !names.has(a.file.name))];
    });
  }

  function removeStaged(name: string) {
    setStaged((prev) => prev.filter((s) => s.file.name !== name));
  }

  async function handleUpload() {
    if (staged.length === 0) return;
    setIsUploading(true);
    setError(null);
    const formData = new FormData();
    for (const { file } of staged) formData.append('files', file);
    if (folder.trim()) formData.append('folder', folder.trim());
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al subir archivos');
      setStaged([]);
      setLastResult(data);
      setManualFolder(false);
      onUploadComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al subir archivos');
    } finally {
      setIsUploading(false);
    }
  }

  const hasZip = staged.some((s) => s.type === 'zip');
  const nonZipCount = staged.filter((s) => s.type !== 'zip').length;

  const label: React.CSSProperties = {
    fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em',
    textTransform: 'uppercase', color: 'var(--fg-3)',
  };

  const inputWrap: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 6,
    background: 'var(--bg-elev)', border: '1px solid var(--border)',
    borderRadius: 7, padding: '0 9px',
  };

  return (
    <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 9 }}>
      {/* Carpeta destino */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <label style={label}>Carpeta destino</label>
        <div style={inputWrap}>
          <span style={{ color: 'var(--fg-3)', fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>/</span>
          <input
            type="text"
            value={folder}
            onChange={(e) => { setFolder(e.target.value); setManualFolder(true); }}
            placeholder="raíz del vault"
            style={{
              flex: 1, border: 'none', background: 'transparent',
              color: 'var(--fg)', fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12, padding: '7px 0',
            }}
          />
          {folder && (
            <button
              onClick={() => { setFolder(''); setManualFolder(false); }}
              title="Limpiar"
              style={{ border: 'none', background: 'transparent', color: 'var(--fg-3)', cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: 0 }}
            >×</button>
          )}
        </div>
      </div>

      {/* Drop / tap zone */}
      <div
        onDragOver={!isMobile ? (e) => { e.preventDefault(); setIsDragging(true); } : undefined}
        onDragLeave={!isMobile ? () => setIsDragging(false) : undefined}
        onDrop={!isMobile ? (e) => { e.preventDefault(); setIsDragging(false); stageFiles(e.dataTransfer.files); } : undefined}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `1.5px dashed ${isDragging ? 'var(--blue)' : 'var(--border-strong)'}`,
          background: isDragging ? 'var(--blue-bg)' : 'transparent',
          borderRadius: 9,
          padding: isMobile ? '20px 12px' : '16px 12px',
          textAlign: 'center', cursor: 'pointer',
          transition: 'all .12s',
          touchAction: 'manipulation',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        {isMobile ? (
          <>
            <div style={{ fontSize: 22, marginBottom: 6 }}>⬆</div>
            <div style={{ fontSize: 13, color: 'var(--fg-2)', fontWeight: 600 }}>Subir archivos</div>
            <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 3, lineHeight: 1.5 }}>
              Toca para seleccionar
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 12.5, color: 'var(--fg-2)', fontWeight: 500 }}>Arrastra archivos aquí</div>
            <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 3, lineHeight: 1.5 }}>
              .md · .pdf · .txt · .docx · .odt<br />.epub · .rtf · .html · .zip
            </div>
          </>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".md,.pdf,.zip,.txt,.docx,.odt,.epub,.rtf,.html,.htm"
        style={{ display: 'none' }}
        onChange={(e) => { if (e.target.files) { stageFiles(e.target.files); e.target.value = ''; } }}
      />

      {/* Cola de archivos */}
      {staged.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {staged.map(({ file, type }) => (
            <div key={file.name} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'var(--bg-elev)', border: '1px solid var(--border)',
              borderRadius: 6, padding: '6px 8px',
            }}>
              <div style={{ width: 6, height: 6, borderRadius: 2, background: TYPE_COLOR[type] ?? 'var(--blue)', flexShrink: 0 }} />
              <span style={{
                flex: 1, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5,
                color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }} title={file.name}>{file.name}</span>
              <span style={{ fontSize: 10, color: 'var(--fg-3)', flexShrink: 0 }}>{type.toUpperCase()}</span>
              <span style={{ fontSize: 10, color: 'var(--fg-3)', flexShrink: 0 }}>{fmtSize(file.size)}</span>
              <button
                onClick={() => removeStaged(file.name)}
                style={{
                  width: 18, height: 18, flexShrink: 0, border: 'none',
                  background: 'transparent', color: 'var(--fg-3)',
                  cursor: 'pointer', borderRadius: 4, fontSize: 14, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
                title="Quitar"
              >×</button>
            </div>
          ))}

          {hasZip && nonZipCount === 0 && (
            <p style={{ fontSize: 11, color: 'var(--fg-3)', fontStyle: 'italic', margin: 0 }}>
              La carpeta se ignora para .zip — se preserva la estructura interna.
            </p>
          )}
          {hasZip && nonZipCount > 0 && (
            <p style={{ fontSize: 11, color: 'var(--fg-3)', fontStyle: 'italic', margin: 0 }}>
              La carpeta aplica solo a archivos individuales (no .zip).
            </p>
          )}

          <button
            onClick={handleUpload}
            disabled={isUploading}
            style={{
              marginTop: 3, border: 'none', background: 'var(--accent)', color: 'var(--accent-fg)',
              borderRadius: 7,
              padding: isMobile ? '13px 9px' : 9,
              fontSize: isMobile ? 14 : 12.5, fontWeight: 600,
              cursor: 'pointer', opacity: isUploading ? 0.5 : 1,
              touchAction: 'manipulation',
            }}
          >
            {isUploading ? 'Procesando…' : `Subir ${staged.length} archivo${staged.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      )}

      {error && <p style={{ fontSize: 12, color: 'var(--red)', margin: 0 }}>{error}</p>}

      {lastResult && (
        <div style={{ fontSize: 12, color: 'var(--fg-2)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ margin: 0 }}>
            {lastResult.total} archivo{lastResult.total !== 1 ? 's' : ''} procesado{lastResult.total !== 1 ? 's' : ''}
            {lastResult.new > 0 && ` · ${lastResult.new} nuevo${lastResult.new !== 1 ? 's' : ''}`}
            {lastResult.changed > 0 && ` · ${lastResult.changed} modificado${lastResult.changed !== 1 ? 's' : ''}`}
          </p>

          {lastResult.needsEmbedding && (
            <div style={{
              background: 'var(--amber-bg)', border: '1px solid var(--amber-bd)',
              borderRadius: 8, padding: '10px 11px', animation: 'wwfade .25s ease',
              display: 'flex', flexDirection: 'column', gap: 8,
            }}>
              <div style={{ fontSize: 12, color: 'var(--amber)', fontWeight: 600 }}>
                ¿Ejecutar indexado semántico?
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => { setLastResult(null); onRequestEmbed(); }}
                  style={{
                    flex: 1, border: 'none', background: 'var(--amber)', color: '#fff',
                    borderRadius: 6, padding: 7, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  Sí, indexar ahora
                </button>
                <button
                  onClick={() => setLastResult(null)}
                  style={{
                    border: '1px solid var(--amber-bd)', background: 'transparent', color: 'var(--amber)',
                    borderRadius: 6, padding: '7px 10px', fontSize: 11.5, fontWeight: 500, cursor: 'pointer',
                  }}
                >
                  Omitir
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
