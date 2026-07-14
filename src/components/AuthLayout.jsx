import React from "react";
import { Link } from "react-router-dom";
import PoweredByBadge from "@/components/tecin/PoweredByBadge";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/a8a429621_generated_image.png";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link to="/" className="inline-block">
            <img
              src={LOGO_URL}
              alt="Sentix IA"
              className="h-56 w-auto mx-auto mb-4"
            />
          </Link>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="text-muted-foreground mt-2">{subtitle}</p>}
          <PoweredByBadge className="mt-4" />
        </div>
        <div className="bg-card rounded-2xl shadow-sm border border-border p-8">
          {children}
        </div>
        {footer && (
          <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>
        )}
      </div>
    </div>
  );
}