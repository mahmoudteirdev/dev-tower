import { notFound } from "next/navigation";
import { KitGallery } from "./KitGallery";

export const metadata = { title: "Component kit · Dev Tower" };

/** Dev-only gallery of the dt- components, to check against the Step7-Components board. */
export default function KitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <KitGallery />;
}
