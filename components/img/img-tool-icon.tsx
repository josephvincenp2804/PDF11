import {
  ArrowLeftRight,
  Crop,
  EyeOff,
  IdCard,
  Minimize2,
  Scaling,
  ShieldCheck,
  Stamp,
} from "lucide-react";
import type { ImgToolId } from "@/lib/img-tools-registry";

export function ImgToolIcon({
  id,
  className,
}: {
  id: ImgToolId;
  className?: string;
}) {
  switch (id) {
    case "compress":
      return <Minimize2 className={className} />;
    case "convert":
      return <ArrowLeftRight className={className} />;
    case "resize":
      return <Scaling className={className} />;
    case "crop":
      return <Crop className={className} />;
    case "metadata":
      return <ShieldCheck className={className} />;
    case "redact":
      return <EyeOff className={className} />;
    case "watermark":
      return <Stamp className={className} />;
    case "passport":
      return <IdCard className={className} />;
  }
}
