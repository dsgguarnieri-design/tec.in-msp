import React from "react";
import { Construction } from "lucide-react";

export default function UnderConstruction({ title = "Em Construção", message = "Esta área está em desenvolvimento e em breve estará disponível para gestores." }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-5">
        <Construction className="w-10 h-10 text-primary" />
      </div>
      <h2 className="text-xl font-heading font-bold text-foreground">{title}</h2>
      <p className="text-sm text-foreground/50 mt-2 max-w-sm">{message}</p>
    </div>
  );
}