import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  KeyboardSensor,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import type { Sheet } from "./engine";
function Tile({ id, children }: { id: string; children: React.ReactNode }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      className="tile"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 5 : 0,
      }}
    >
      <button className="grip" title="Drag page" {...attributes} {...listeners}>
        <GripVertical />
      </button>
      {children}
    </div>
  );
}
export function Sort({
  items,
  selected,
  onSort,
  render,
}: {
  items: Sheet[];
  selected: string[];
  onSort: (a: Sheet[]) => void;
  render: (p: Sheet, i: number) => React.ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const ids = selected.includes(String(active.id))
          ? selected
          : [String(active.id)];
        if (ids.includes(String(over.id))) return;
        const rest = items.filter((p) => !ids.includes(p.id)),
          moving = items.filter((p) => ids.includes(p.id));
        const forward =
          items.findIndex((p) => p.id === active.id) <
          items.findIndex((p) => p.id === over.id);
        rest.splice(
          rest.findIndex((p) => p.id === over.id) + (forward ? 1 : 0),
          0,
          ...moving,
        );
        onSort(rest);
      }}
    >
      <SortableContext items={items.map((p) => p.id)}>
        {items.map((p, i) => (
          <Tile key={p.id} id={p.id}>
            {render(p, i)}
          </Tile>
        ))}
      </SortableContext>
    </DndContext>
  );
}
