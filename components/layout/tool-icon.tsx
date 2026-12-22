import {
  FileImage,
  FileKey2,
  Files,
  ImagePlus,
  Layers,
  Minimize2,
  Scissors,
  Stamp,
  type LucideProps,
} from "lucide-react";
import type { ToolId } from "@/lib/tools-registry";

export function ToolIcon({
  id,
  className,
  ...props
}: { id: ToolId } & LucideProps) {
  switch (id) {
    case "compress":
      return <Minimize2 className={className} {...props} />;
    case "image-to-pdf":
      return <ImagePlus className={className} {...props} />;
    case "pdf-to-image":
      return <FileImage className={className} {...props} />;
    case "merge":
      return <Files className={className} {...props} />;
    case "split":
      return <Scissors className={className} {...props} />;
    case "organize":
      return <Layers className={className} {...props} />;
    case "watermark":
      return <Stamp className={className} {...props} />;
    case "protect":
      return <FileKey2 className={className} {...props} />;
  }
}

