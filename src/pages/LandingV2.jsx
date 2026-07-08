import React from "react";
import Navbar from "@/components/tecin/Navbar";
import HeroClean from "@/components/tecin/HeroClean";
import TrustBand from "@/components/tecin/TrustBand";
import FeatureMatrix from "@/components/tecin/FeatureMatrix";
import RecoverySimulator from "@/components/tecin/RecoverySimulator";
import HowItWorks from "@/components/tecin/HowItWorks";
import Testimonials from "@/components/tecin/Testimonials";
import FAQ from "@/components/tecin/FAQ";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";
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
        <HowItWorks />
        <Testimonials />
        <FAQ />
        <ComplianceFooter />
      </main>
      <FloatingWhatsApp />
      <CookieConsent />
    </div>
  );
}