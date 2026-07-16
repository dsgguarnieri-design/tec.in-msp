import React, { useState, useEffect } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { GripVertical } from "lucide-react";

export default function DraggableWidgetGrid({ id, widgets, direction = "horizontal", className = "" }) {
  const storageKey = `sentix-dashboard-${id}-order`;

  const [order, setOrder] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const savedIds = JSON.parse(saved);
        const ordered = savedIds.map(sid => widgets.find(w => w.id === sid)).filter(Boolean);
        const newWidgets = widgets.filter(w => !savedIds.includes(w.id));
        return [...ordered, ...newWidgets];
      }
    } catch { /* ignore */ }
    return widgets;
  });

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(order.map(w => w.id)));
  }, [order]);

  const handleDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const newOrder = Array.from(order);
    const [moved] = newOrder.splice(result.source.index, 1);
    newOrder.splice(result.destination.index, 0, moved);
    setOrder(newOrder);
  };

  const containerClass = direction === "horizontal"
    ? `flex flex-col lg:flex-row gap-6 ${className}`
    : `flex flex-col gap-4 ${className}`;

  const itemClass = direction === "horizontal"
    ? "flex-1 min-w-0"
    : "w-full";

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <Droppable droppableId={id} direction={direction === "horizontal" ? "horizontal" : "vertical"}>
        {(provided) => (
          <div ref={provided.innerRef} {...provided.droppableProps} className={containerClass}>
            {order.map((widget, index) => (
              <Draggable key={widget.id} draggableId={widget.id} index={index}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    className={`${itemClass} ${snapshot.isDragging ? "z-50" : ""}`}
                    style={provided.draggableProps.style}
                  >
                    <div className="group relative h-full">
                      <div
                        {...provided.dragHandleProps}
                        className="absolute top-2 right-2 z-20 p-1 rounded-md bg-white border border-border shadow-sm cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Arraste para reordenar"
                      >
                        <GripVertical className="w-3.5 h-3.5 text-foreground/40" />
                      </div>
                      <div className={`h-full transition-shadow ${snapshot.isDragging ? "shadow-lg ring-2 ring-primary/30 rounded-xl" : ""}`}>
                        {widget.element}
                      </div>
                    </div>
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}