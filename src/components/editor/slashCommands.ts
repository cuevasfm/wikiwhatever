import type { Editor, Range } from '@tiptap/core';

export interface SlashCommandDef {
  id: string;
  label: string;
  desc: string;
  icon: string;
  action: (editor: Editor, range: Range) => void;
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    id: 'p', label: 'Texto', desc: 'Párrafo normal', icon: 'T',
    action: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run(),
  },
  {
    id: 'h1', label: 'Título 1', desc: 'Encabezado grande', icon: 'H1',
    action: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run(),
  },
  {
    id: 'h2', label: 'Título 2', desc: 'Encabezado mediano', icon: 'H2',
    action: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run(),
  },
  {
    id: 'h3', label: 'Título 3', desc: 'Encabezado pequeño', icon: 'H3',
    action: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run(),
  },
  {
    id: 'ul', label: 'Lista', desc: 'Lista con viñetas', icon: '•',
    action: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run(),
  },
  {
    id: 'ol', label: 'Lista numerada', desc: 'Con números', icon: '1.',
    action: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run(),
  },
  {
    id: 'todo', label: 'Tareas', desc: 'Lista de verificación', icon: '☑',
    action: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run(),
  },
  {
    id: 'code', label: 'Código', desc: 'Bloque con resaltado de sintaxis', icon: '<>',
    action: (e, r) => e.chain().focus().deleteRange(r).setCodeBlock().run(),
  },
  {
    id: 'quote', label: 'Cita', desc: 'Bloque de cita', icon: '"',
    action: (e, r) => e.chain().focus().deleteRange(r).setBlockquote().run(),
  },
  {
    id: 'table', label: 'Tabla', desc: 'Tabla 3×3 con encabezado', icon: '⊞',
    action: (e, r) =>
      e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: 'hr', label: 'Separador', desc: 'Línea horizontal', icon: '—',
    action: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run(),
  },
];

export function filterCommands(query: string): SlashCommandDef[] {
  if (!query) return SLASH_COMMANDS;
  const q = query.toLowerCase();
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.label.toLowerCase().includes(q) ||
      cmd.desc.toLowerCase().includes(q) ||
      cmd.id.includes(q),
  );
}
