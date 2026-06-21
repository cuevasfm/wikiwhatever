'use client';

import { useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef } from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Extension } from '@tiptap/core';
import { Suggestion } from '@tiptap/suggestion';
import type { SuggestionProps, SuggestionKeyDownProps } from '@tiptap/suggestion';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import { common, createLowlight } from 'lowlight';
import { filterCommands } from './slashCommands';
import type { SlashCommandDef } from './slashCommands';
import { SlashMenuUI } from './SlashMenuUI';

// Link no se importa porque tiptap-markdown incluye su propia extensión Link interna.

const lowlight = createLowlight(common);

// Extiende @tiptap/extension-table con el storage markdown que necesita tiptap-markdown
// para serializar tablas de vuelta a texto. Reemplaza el nodo Table mínimo de
// tiptap-markdown (que tiene serialización pero sin schema de edición) con uno completo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeTable(state: any, node: any) {
  const rows: any[] = node.content?.content ?? [];
  if (!rows.length) { state.closeBlock(node); return; }

  const firstRowCells: any[] = rows[0]?.content?.content ?? [];
  const hasInvalidHeader = firstRowCells.some(
    (cell: any) =>
      cell.type.name !== 'tableHeader' ||
      (cell.attrs?.colspan ?? 1) > 1 ||
      (cell.attrs?.rowspan ?? 1) > 1 ||
      cell.childCount > 1,
  );

  if (hasInvalidHeader) {
    // Tabla compleja (celdas con spans, sin fila de encabezado): no se puede
    // serializar como markdown, se omite. En la práctica estas tablas no se crean
    // con el editor básico.
    state.closeBlock(node);
    return;
  }

  state.inTable = true;
  rows.forEach((row: any, i: number) => {
    const cells: any[] = row.content?.content ?? [];
    state.write('| ');
    cells.forEach((col: any, j: number) => {
      if (j) state.write(' | ');
      const cellContent = col.firstChild;
      if (cellContent?.textContent?.trim()) state.renderInline(cellContent);
    });
    state.write(' |');
    state.ensureNewLine();
    if (i === 0) {
      state.write(`| ${cells.map(() => '---').join(' | ')} |`);
      state.ensureNewLine();
    }
  });
  state.closeBlock(node);
  state.inTable = false;
}

const MarkdownTable = Table.extend({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addOptions(): any {
    return { ...this.parent?.(), resizable: false };
  },
  addStorage() {
    return {
      markdown: {
        serialize: serializeTable,
        parse: {},
      },
    };
  },
});

export interface WikiEditorHandle {
  getMarkdown: () => string;
  setMarkdown: (md: string) => void;
  focus: () => void;
}

interface SlashMenuState {
  x: number;
  yBottom: number;
  yTop: number;
  items: SlashCommandDef[];
  selectedIndex: number;
  command: (item: SlashCommandDef) => void;
}

interface SlashCallbacks {
  onStart: (props: SuggestionProps<SlashCommandDef>) => void;
  onUpdate: (props: SuggestionProps<SlashCommandDef>) => void;
  onExit: () => void;
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
}

interface Props {
  content: string;
  isMobile?: boolean;
  onSave?: () => void;
  onCancel?: () => void;
}

export const WikiEditor = forwardRef<WikiEditorHandle, Props>(
  function WikiEditor({ content, isMobile, onSave, onCancel }, ref) {
    const [slashMenu, setSlashMenu] = useState<SlashMenuState | null>(null);

    // Ref siempre actualizado con el estado actual del menú (para onKeyDown sin closure stale)
    const slashMenuRef = useRef<SlashMenuState | null>(null);
    slashMenuRef.current = slashMenu;

    // Callbacks que lee el plugin de Suggestion — se actualizan en cada render
    const callbacksRef = useRef<SlashCallbacks>({
      onStart: () => {},
      onUpdate: () => {},
      onExit: () => {},
      onKeyDown: () => false,
    });

    // Actualizar callbacks en cada render (patrón mutable-ref para evitar stale closures)
    callbacksRef.current = {
      onStart(props) {
        const rect = props.clientRect?.();
        if (!rect) return;
        setSlashMenu({
          x: rect.left,
          yBottom: rect.bottom,
          yTop: rect.top,
          items: props.items,
          selectedIndex: 0,
          command: props.command,
        });
      },
      onUpdate(props) {
        const rect = props.clientRect?.();
        setSlashMenu((prev) =>
          prev
            ? {
                ...prev,
                x: rect?.left ?? prev.x,
                yBottom: rect?.bottom ?? prev.yBottom,
                yTop: rect?.top ?? prev.yTop,
                items: props.items,
                selectedIndex: 0,
                command: props.command,
              }
            : null,
        );
      },
      onExit() {
        setSlashMenu(null);
      },
      onKeyDown({ event }) {
        const menu = slashMenuRef.current;
        if (!menu) return false;

        if (event.key === 'ArrowDown') {
          setSlashMenu((prev) =>
            prev ? { ...prev, selectedIndex: (prev.selectedIndex + 1) % Math.max(prev.items.length, 1) } : null,
          );
          return true;
        }
        if (event.key === 'ArrowUp') {
          setSlashMenu((prev) =>
            prev
              ? {
                  ...prev,
                  selectedIndex:
                    (prev.selectedIndex - 1 + Math.max(prev.items.length, 1)) %
                    Math.max(prev.items.length, 1),
                }
              : null,
          );
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          const item = menu.items[menu.selectedIndex];
          if (item) {
            menu.command(item);
            setSlashMenu(null);
          }
          return true;
        }
        if (event.key === 'Escape') {
          setSlashMenu(null);
          return true;
        }
        return false;
      },
    };

    // Extensión de slash command — se crea una sola vez
    const SlashCommandExtension = useMemo(
      () =>
        Extension.create({
          name: 'slashCommand',
          addProseMirrorPlugins() {
            return [
              Suggestion<SlashCommandDef>({
                editor: this.editor,
                char: '/',
                startOfLine: false,
                allowSpaces: false,
                items: ({ query }) => filterCommands(query),
                command: ({ editor, range, props: item }) => item.action(editor, range),
                render: () => ({
                  onStart: (props) => callbacksRef.current.onStart(props),
                  onUpdate: (props) => callbacksRef.current.onUpdate(props),
                  onExit: () => callbacksRef.current.onExit(),
                  onKeyDown: (props) => callbacksRef.current.onKeyDown(props),
                }),
              }),
            ];
          },
        }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    );

    const editor = useEditor({
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({ codeBlock: false }),
        Markdown.configure({ html: false, transformCopiedText: true }),
        CodeBlockLowlight.configure({ lowlight }),
        Placeholder.configure({ placeholder: 'Escribe algo o usa / para insertar un bloque…' }),
        TaskList,
        TaskItem.configure({ nested: true }),
        // MarkdownTable después de Markdown para sobreescribir el nodo Table mínimo
        // que tiptap-markdown registra internamente (sin schema de edición real).
        MarkdownTable,
        TableRow,
        TableCell,
        TableHeader,
        SlashCommandExtension,
      ],
      content,
      editorProps: {
        handleKeyDown(_view, event) {
          if ((event.ctrlKey || event.metaKey) && event.key === 's') {
            event.preventDefault();
            onSave?.();
            return true;
          }
          if (event.key === 'Escape' && !slashMenuRef.current) {
            onCancel?.();
            return true;
          }
          return false;
        },
      },
    });

    // ── Toolbar de tabla con retardo ────────────────────────────────────────
    const [tablePos, setTablePos] = useState<{ x: number; y: number } | null>(null);
    const tableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isToolbarActionRef = useRef(false); // evita ocultar toolbar cuando el propio botón modifica el doc

    useEffect(() => {
      if (!editor) return;

      const clearTimer = () => {
        if (tableTimerRef.current) { clearTimeout(tableTimerRef.current); tableTimerRef.current = null; }
      };

      const inTableCell = () => {
        const { $from } = editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const n = $from.node(d).type.name;
          if (n === 'tableCell' || n === 'tableHeader') return true;
        }
        return false;
      };

      const getTableBottom = () => {
        const { $from } = editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === 'table') {
            const dom = editor.view.nodeDOM($from.before(d)) as Element | null;
            if (dom) { const r = dom.getBoundingClientRect(); return { x: r.left, y: r.bottom + 8 }; }
          }
        }
        const c = editor.view.coordsAtPos(editor.state.selection.from);
        return { x: c.left, y: c.bottom + 8 };
      };

      const onUpdate = () => {
        if (isToolbarActionRef.current) { isToolbarActionRef.current = false; return; }
        clearTimer();
        setTablePos(null);
      };

      const onSelection = () => {
        if (inTableCell()) {
          if (!tableTimerRef.current) {
            tableTimerRef.current = setTimeout(() => {
              tableTimerRef.current = null;
              if (inTableCell()) setTablePos(getTableBottom());
            }, 2500);
          }
        } else {
          clearTimer();
          setTablePos(null);
        }
      };

      editor.on('update', onUpdate);
      editor.on('selectionUpdate', onSelection);
      return () => {
        editor.off('update', onUpdate);
        editor.off('selectionUpdate', onSelection);
        clearTimer();
      };
    }, [editor]);

    useImperativeHandle(ref, () => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      getMarkdown: () => (editor?.storage as any)?.markdown?.getMarkdown() ?? '',
      setMarkdown: (md: string) => { editor?.commands.setContent(md); },
      focus: () => { editor?.commands.focus('end'); },
    }), [editor]);

    // Sincroniza cuando se abre un archivo diferente mientras el editor está montado
    useEffect(() => {
      if (!editor || editor.isDestroyed) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const current = (editor.storage as any)?.markdown?.getMarkdown();
      if (current !== content) editor.commands.setContent(content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [content]);

    const proseClasses = [
      'prose prose-stone dark:prose-invert max-w-none',
      'prose-headings:font-semibold prose-headings:tracking-tight',
      'prose-code:text-sm prose-code:before:content-none prose-code:after:content-none',
      'prose-pre:bg-[var(--bg-elev)] prose-pre:border prose-pre:border-[var(--border)]',
      'prose-a:text-[var(--blue)] dark:prose-a:text-[var(--blue)] prose-a:no-underline hover:prose-a:underline',
      'prose-blockquote:border-l-[var(--border-strong)]',
      'prose-table:text-sm',
    ].join(' ');

    return (
      <div className="wiki-editor" style={{ minHeight: isMobile ? 300 : 400 }}>
        {/* BubbleMenu — aparece al seleccionar texto */}
        {editor && (
          <BubbleMenu editor={editor} options={{ placement: 'top' }}>
            <div className="wiki-bubble-menu">
              <button
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={editor.isActive('bold') ? 'active' : ''}
                title="Negrita"
              >
                <strong>B</strong>
              </button>
              <button
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={editor.isActive('italic') ? 'active' : ''}
                title="Cursiva"
              >
                <em>I</em>
              </button>
              <button
                onClick={() => editor.chain().focus().toggleStrike().run()}
                className={editor.isActive('strike') ? 'active' : ''}
                title="Tachado"
              >
                <s>S</s>
              </button>
              <button
                onClick={() => editor.chain().focus().toggleCode().run()}
                className={editor.isActive('code') ? 'active' : ''}
                title="Código inline"
              >
                {'</>'}
              </button>
              <div className="wiki-bubble-sep" />
              <button
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={editor.isActive('heading', { level: 1 }) ? 'active' : ''}
                title="Título 1"
              >
                H1
              </button>
              <button
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={editor.isActive('heading', { level: 2 }) ? 'active' : ''}
                title="Título 2"
              >
                H2
              </button>
              <button
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                className={editor.isActive('heading', { level: 3 }) ? 'active' : ''}
                title="Título 3"
              >
                H3
              </button>
              <div className="wiki-bubble-sep" />
              <button
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={editor.isActive('bulletList') ? 'active' : ''}
                title="Lista"
              >
                ≡
              </button>
              <button
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                className={editor.isActive('blockquote') ? 'active' : ''}
                title="Cita"
              >
                "
              </button>
            </div>
          </BubbleMenu>
        )}

        {/* Toolbar de tabla — portal flotante con retardo de 2.5 s */}
        {tablePos && editor && typeof document !== 'undefined' && createPortal(
          <div
            className="wiki-table-toolbar"
            style={{ position: 'fixed', left: tablePos.x, top: tablePos.y, zIndex: 9998 }}
          >
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().addColumnBefore().run(); }}
              title="Insertar columna a la izquierda"
            >←<span>Col</span></button>
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().addColumnAfter().run(); }}
              title="Insertar columna a la derecha"
            ><span>Col</span>→</button>
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().deleteColumn().run(); }}
              title="Eliminar columna"
              className="danger"
            >✕<span>Col</span></button>
            <div className="wiki-table-toolbar-sep" />
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().addRowBefore().run(); }}
              title="Insertar fila arriba"
            >↑<span>Fila</span></button>
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().addRowAfter().run(); }}
              title="Insertar fila abajo"
            >↓<span>Fila</span></button>
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().deleteRow().run(); }}
              title="Eliminar fila"
              className="danger"
            >✕<span>Fila</span></button>
            <div className="wiki-table-toolbar-sep" />
            <button
              onMouseDown={(e) => { e.preventDefault(); isToolbarActionRef.current = true; editor.chain().focus().deleteTable().run(); }}
              title="Eliminar tabla"
              className="danger"
            >🗑</button>
          </div>,
          document.body,
        )}

        {/* Área de edición con estilos prose */}
        <div className={proseClasses}>
          <EditorContent editor={editor} className="wiki-editor-content" />
        </div>

        {/* Slash command menu — portal al body */}
        {slashMenu && (
          <SlashMenuUI
            x={slashMenu.x}
            yBottom={slashMenu.yBottom}
            yTop={slashMenu.yTop}
            items={slashMenu.items}
            selectedIndex={slashMenu.selectedIndex}
            onSelect={(item) => {
              slashMenu.command(item);
              setSlashMenu(null);
            }}
          />
        )}
      </div>
    );
  },
);
