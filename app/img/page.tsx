import { ImgDashboardClient } from "@/components/img/img-dashboard-client";

export default function ImgHomePage() {
  return (
    <>
      <h1 className="sr-only">
        IMG11 — Free Online Photo Editor, Image Compressor, Converter, Resizer, Cropper and EXIF Scrubber
      </h1>
      <ImgDashboardClient />
    </>
  );
}
