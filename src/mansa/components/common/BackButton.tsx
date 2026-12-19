import React from "react";
import { ChevronLeft } from "lucide-react";

interface BackButtonProps {
  onBack?: () => void;
  fallbackHref?: string;
  ariaLabel?: string;
  className?: string;
}

export const BackButton: React.FC<BackButtonProps> = ({
  onBack,
  fallbackHref = "/app",
  ariaLabel = "Retour",
  className = "",
}) => {
  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }
    if (typeof window !== "undefined") window.location.assign(fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={ariaLabel}
      className={`flex size-9 shrink-0 items-center justify-center rounded-full border border-[#222429] bg-[#111214] text-white transition-colors active:bg-[#222429] hover:border-[#33363d] hover:text-white ${className}`}
    >
      <ChevronLeft className="size-4" strokeWidth={1.8} />
    </button>
  );
};
