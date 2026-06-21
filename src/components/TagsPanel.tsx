'use client';

import { useState, useEffect, useRef } from 'react';

interface Tag {
  tag: string;
  count: number;
}

interface TagDoc {
  path: string;
  title: string | null;
}

interface Props {
  onFileClick: (path: string) => void;
  openFile: string | null;
}

export function TagsPanel({ onFileClick, openFile }: Props) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [tagDocs, setTagDocs] = useState<TagDoc[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  // Ref para que refetchTags (registrado una sola vez) acceda al tag seleccionado actual
  const selectedTagRef = useRef<string | null>(null);

  useEffect(() => { selectedTagRef.current = selectedTag; }, [selectedTag]);

  function refetchTags() {
    fetch('/api/tags')
      .then(res => res.json())
      .then((data: Tag[]) => {
        setTags(data);
        // Si hay un tag expandido, recargar también su lista de documentos
        const cur = selectedTagRef.current;
        if (cur) {
          fetch(`/api/tags?tag=${encodeURIComponent(cur)}`)
            .then(r => r.json())
            .then((docs: TagDoc[]) => setTagDocs(docs))
            .catch(() => {});
        }
      })
      .catch(() => {});
  }

  useEffect(() => {
    fetch('/api/tags')
      .then(res => res.json())
      .then((data: Tag[]) => { setTags(data); setIsLoading(false); })
      .catch(() => setIsLoading(false));

    window.addEventListener('ww:tags-changed', refetchTags);
    return () => window.removeEventListener('ww:tags-changed', refetchTags);
  }, []);

  async function handleTagClick(tag: string) {
    if (selectedTag === tag) {
      setSelectedTag(null);
      setTagDocs([]);
      return;
    }
    setSelectedTag(tag);
    setIsLoadingDocs(true);
    try {
      const res = await fetch(`/api/tags?tag=${encodeURIComponent(tag)}`);
      const docs: TagDoc[] = await res.json();
      setTagDocs(docs);
    } catch { /* ignore */ }
    setIsLoadingDocs(false);
  }

  if (isLoading) {
    return (
      <div style={{ padding: '16px 12px', fontSize: 12, color: 'var(--fg-3)', textAlign: 'center' }}>
        Cargando tags…
      </div>
    );
  }

  if (!tags.length) {
    return (
      <div style={{ padding: '24px 16px', fontSize: 12, color: 'var(--fg-3)', textAlign: 'center', lineHeight: 1.6 }}>
        <div style={{ fontSize: 22, marginBottom: 8, opacity: 0.4 }}>#</div>
        <p style={{ margin: '0 0 6px' }}>Sin tags en el vault.</p>
        <p style={{ margin: 0, opacity: 0.7, fontSize: 11 }}>
          Añade <code style={{ fontFamily: "'JetBrains Mono', monospace" }}>tags:</code> al frontmatter YAML de tus notas.
        </p>
      </div>
    );
  }

  return (
    <div style={{ padding: '4px 6px' }}>
      {tags.map(({ tag, count }) => (
        <div key={tag}>
          <button
            onClick={() => handleTagClick(tag)}
            style={{
              width: '100%', textAlign: 'left', border: 'none',
              background: selectedTag === tag ? 'var(--hover)' : 'transparent',
              padding: '6px 8px', cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'space-between', gap: 8,
              borderRadius: 6, transition: 'background .1s',
            }}
            onMouseEnter={e => { if (selectedTag !== tag) (e.currentTarget as HTMLElement).style.background = 'var(--hover)'; }}
            onMouseLeave={e => { if (selectedTag !== tag) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span style={{
                color: 'var(--accent)', fontSize: 13, lineHeight: 1,
                flexShrink: 0, fontFamily: "'JetBrains Mono', monospace", fontWeight: 600,
              }}>#</span>
              <span style={{
                fontSize: 12.5, color: 'var(--fg)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>{tag}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
              <span style={{
                fontSize: 10.5, color: 'var(--fg-3)',
                background: 'var(--bg-elev)',
                borderRadius: 10, padding: '1px 7px',
                border: '1px solid var(--border)',
                fontFamily: "'JetBrains Mono', monospace",
              }}>{count}</span>
              <span style={{
                fontSize: 12, color: 'var(--fg-3)',
                transform: selectedTag === tag ? 'rotate(180deg)' : 'none',
                transition: 'transform .15s', display: 'inline-block',
              }}>⌄</span>
            </div>
          </button>

          {selectedTag === tag && (
            <div style={{ margin: '2px 0 4px' }}>
              {isLoadingDocs ? (
                <div style={{ padding: '6px 18px', fontSize: 11, color: 'var(--fg-3)' }}>Cargando…</div>
              ) : tagDocs.length === 0 ? (
                <div style={{ padding: '6px 18px', fontSize: 11, color: 'var(--fg-3)' }}>Sin documentos</div>
              ) : tagDocs.map(doc => {
                const name = doc.title || doc.path.split('/').pop()?.replace(/\.md$/, '') || doc.path;
                const isOpen = openFile === doc.path;
                return (
                  <button
                    key={doc.path}
                    onClick={() => onFileClick(doc.path)}
                    style={{
                      width: '100%', textAlign: 'left', border: 'none',
                      background: isOpen ? 'var(--hover)' : 'transparent',
                      padding: '5px 8px 5px 22px', cursor: 'pointer', borderRadius: 5,
                      display: 'flex', alignItems: 'center', gap: 6,
                      transition: 'background .1s',
                    }}
                    onMouseEnter={e => { if (!isOpen) (e.currentTarget as HTMLElement).style.background = 'var(--hover)'; }}
                    onMouseLeave={e => { if (!isOpen) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  >
                    <span style={{ color: 'var(--fg-3)', fontSize: 10, flexShrink: 0 }}>▸</span>
                    <span style={{
                      fontSize: 12, color: isOpen ? 'var(--fg)' : 'var(--fg-2)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      fontWeight: isOpen ? 500 : 400,
                    }}>
                      {name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
