import React from "react";
import Navbar from "@/components/tecin/Navbar";
import HeroClean from "@/components/tecin/HeroClean";
import TrustBand from "@/components/tecin/TrustBand";
import FeatureMatrix from "@/components/tecin/FeatureMatrix";
import RecoverySimulator from "@/components/tecin/RecoverySimulator";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import CookieConsent from "@/components/tecin/CookieConsent";

export default function LandingV2() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main>
        <HeroClean />
        <TrustBand />
        <FeatureMatrix />
        <RecoverySimulator />
        <ComplianceFooter />
      </main>
      <CookieConsent />
    </div>
  );
}