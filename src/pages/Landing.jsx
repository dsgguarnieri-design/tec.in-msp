import React from "react";
import Navbar from "@/components/tecin/Navbar";
import Hero from "@/components/tecin/Hero";
import FeatureMatrix from "@/components/tecin/FeatureMatrix";
import RecoverySimulator from "@/components/tecin/RecoverySimulator";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main>
        <Hero />
        <FeatureMatrix />
        <RecoverySimulator />
        <ComplianceFooter />
      </main>
    </div>
  );
}