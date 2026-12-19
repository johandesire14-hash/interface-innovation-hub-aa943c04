import React from "react";
import { BackButton } from "./BackButton";

interface SubpageHeaderProps {
  title: string;
  onBack?: () => void;
  fallbackHref?: string;
  rightAction?: React.ReactNode;
  className?: string;
}

export const SubpageHeader: React.FC<SubpageHeaderProps> = ({
  title,
  onBack,
  fallbackHref = "/app",
  rightAction,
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
    <header
      className={`sticky top-0 z-[60] shrink-0 border-b border-[#222429]/70 bg-transparent pt-[env(safe-area-inset-top)] ${className}`}
    >
      <div className="grid h-14 grid-cols-[36px_minmax(0,1fr)_36px] items-center gap-3 px-4">
        <BackButton onBack={handleBack} ariaLabel={`Retour à ${title}`} />
        <h1 className="min-w-0 truncate whitespace-nowrap text-center text-sm font-semibold text-white">
          {title}
        </h1>
        <div className="flex size-9 items-center justify-center">
          {rightAction}
        </div>
      </div>
    </header>
  );
};
