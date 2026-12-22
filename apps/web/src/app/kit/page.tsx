import { notFound } from "next/navigation";
import { KitGallery } from "./KitGallery";

export const metadata = { title: "Component kit · Dev Tower" };

/** Dev-only gallery of every shared component in its states, in either theme. */
export default function KitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <KitGallery />;
}
