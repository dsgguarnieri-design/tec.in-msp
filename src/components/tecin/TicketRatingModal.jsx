import React, { useState } from "react";
import { Star, Loader2, CheckCircle } from "lucide-react";

const RATING_LABELS = {
  1: "Péssimo",
  2: "Ruim",
  3: "Bom",
  4: "Ótimo",
  5: "Excelente",
};

export default function TicketRatingModal({ ticket, onConfirm, onCancel, loading }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  const handleSubmit = () => {
    if (rating < 1 || rating > 5) return;
    onConfirm(rating);
  };

  const displayRating = hover || rating;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4"
      onClick={() => !loading && onCancel()}
    >
      <div
        className="w-full max-w-md bg-card rounded-2xl border border-border shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-center mb-5">
          <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-primary/10 flex items-center justify-center">
            <Star className="w-6 h-6 text-primary" />
          </div>
          <h3 className="text-lg font-heading font-bold text-foreground">Avalie o Atendimento</h3>
          <p className="text-sm text-foreground/60 mt-1">
            Você pode avaliar o atendimento antes de concluir o chamado{" "}
            {ticket?.ticket_number && (
              <span className="font-mono-tech text-primary font-semibold">{ticket.ticket_number}</span>
            )}
            . A avaliação é opcional:
          </p>
        </div>

        <div className="flex justify-center gap-2 mb-3">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              disabled={loading}
              onClick={() => setRating(star)}
              onMouseEnter={() => setHover(star)}
              onMouseLeave={() => setHover(0)}
              className="p-1 transition-transform hover:scale-110 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Star
                className={`w-9 h-9 transition-colors ${
                  star <= displayRating
                    ? "fill-primary text-primary"
                    : "fill-transparent text-foreground/30"
                }`}
              />
            </button>
          ))}
        </div>

        <div className="text-center mb-5 h-5">
          {displayRating > 0 && (
            <span className="text-sm font-semibold text-foreground">
              {displayRating} - {RATING_LABELS[displayRating]}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2 justify-end">
          <button
            onClick={() => onConfirm(null)}
            disabled={loading}
            className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70 hover:bg-secondary transition-colors disabled:opacity-50"
          >
            Concluir sem avaliar
          </button>
          <button
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70 hover:bg-secondary transition-colors disabled:opacity-50"
          >
            Voltar
          </button>
          <button
            onClick={handleSubmit}
            disabled={rating < 1 || loading}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
