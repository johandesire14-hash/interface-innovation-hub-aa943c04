import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ProductShareButtonProps {
  productName: string;
  isCompanyOwner: boolean;
  commissionRate: number;
  isCreatingLink: boolean;
  onAffiliateShare: () => Promise<void>;
}

export function ProductShareButton({
  productName,
  isCompanyOwner,
  commissionRate,
  isCreatingLink,
  onAffiliateShare,
}: ProductShareButtonProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const share = async () => {
    setError("");
    if (!isCompanyOwner && Number.isFinite(commissionRate) && commissionRate > 0) {
      await onAffiliateShare();
      return;
    }
    try {
      const url = window.location.href;
      if (typeof navigator.share === "function") {
        await navigator.share({ title: productName, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError("Le partage a échoué. Réessayez.");
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void share()}
        disabled={isCreatingLink}
        aria-label={copied ? "Lien copié" : "Partager"}
        title={copied ? "Lien copié" : "Partager"}
        className="size-8 rounded-full border border-border text-muted-foreground hover:text-foreground"
      >
        {copied ? <Check /> : <Share2 />}
      </Button>
      <span className="sr-only" role={error ? "alert" : "status"}>
        {error || (copied ? "Lien copié" : "")}
      </span>
    </>
  );
}